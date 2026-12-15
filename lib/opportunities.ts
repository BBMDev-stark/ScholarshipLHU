import { config, db, digest, flatten, Query, secret } from "./db";
import { actor, limit, need, scholarshipMail } from "./service";
import { phase, Row } from "./shared";
import { explain, extractNotice } from "./assistant";
const base = () => process.env.APP_URL || "http://localhost:3000";
const vietnam = (d: Date) =>
  new Date(+d + 7 * 3600000).toISOString().slice(0, 10);
export async function announce(q: Query, id: number, days: number) {
  const [s] = await q(
    "SELECT s.*,c.name FROM scholarships s JOIN catalogs c ON c.kind='category' AND c.code=s.category WHERE s.id=$1 AND c.active AND NOT s.deleted AND NOT s.closed AND s.publication='PUBLISHED' AND (s.deadline_at>=now() OR (s.deadline_at IS NULL AND s.data->>'fit_intake'='true'))",
    [id],
  );
  if (!s) return;
  const log = await q(
    "INSERT INTO reminder_logs(scholarship_id,milestone_days) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING scholarship_id",
    [id, days],
  );
  if (!log.length) return;
  const { subject, body } = scholarshipMail(s, days);
  await q(
    "INSERT INTO outbox(recipient,subject,body,subscriber_id,scholarship_id,milestone_days) SELECT email,$1,$2 || unsubscribe_token,id,$3,$4 FROM subscribers WHERE $5=ANY(category_codes) ON CONFLICT DO NOTHING",
    [subject, body, id, days, s.category],
  );
}
export async function reminders(now = new Date()) {
  const { tx } = await db();
  const today = vietnam(now);
  if (+new Date(today + "T08:00:00+07:00") > +now) return;
  await tx(async (q) => {
    // Expired pending requests never replace an already confirmed subscription.
    await q(
      "DELETE FROM outbox o USING subscribers s WHERE o.subscriber_id=s.id AND s.expires<=now() AND o.scholarship_id IS NULL",
    );
    await q(
      "DELETE FROM subscribers WHERE expires<=now() AND cardinality(category_codes)=0",
    );
    await q(
      "UPDATE subscribers SET pending_codes=NULL,confirmation=NULL,expires=NULL WHERE expires<=now()",
    );
    const settings = await config(q);
    if (
      settings.daily_summary === true &&
      (
        await q(
          "INSERT INTO summary_days(day) VALUES($1::date-1) ON CONFLICT DO NOTHING RETURNING day",
          [today],
        )
      ).length
    ) {
      const groups = await q(
        `SELECT s.title,s.year,count(*) AS n FROM applications a JOIN scholarships s ON a.scholarship_id=s.id
        WHERE NOT s.deleted AND NOT (s.data ? 'archived_demo')
        AND a.created_at >= (($1::date-1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
        AND a.created_at < ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
        GROUP BY s.id ORDER BY s.title`,
        [today],
      );
      const day = vietnam(new Date(+now - 86400000))
        .split("-")
        .reverse()
        .join("/");
      const subject = "Tổng hợp hồ sơ ngày " + day;
      const body = [
        subject,
        ...groups.map((r) => r.title + " (" + r.year + ") · " + r.n + " đơn"),
        "Tổng số đơn: " + groups.reduce((sum, r) => sum + Number(r.n), 0),
      ].join("\n");
      await q(
        "INSERT INTO outbox(recipient,subject,body) SELECT email,$1,$2 FROM admins WHERE active AND role='ADMIN'",
        [subject, body],
      );
    }
    const days = String(settings.milestones || "60,30,7")
      .split(",")
      .map(Number);
    const rows = await q(
      `SELECT s.id, (s.deadline_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-$1::date AS days FROM scholarships s
 WHERE s.publication='PUBLISHED' AND NOT s.deleted AND NOT s.closed AND ((s.deadline_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-$1::date)=ANY($2::int[])
 AND NOT EXISTS(SELECT 1 FROM reminder_logs l WHERE l.scholarship_id=s.id AND l.milestone_days=(s.deadline_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-$1::date)`,
      [today, days],
    );
    for (const s of rows) await announce(q, s.id, s.days);
  });
}
async function subscribe(req: Request) {
  const { q, tx } = await db();
  const v = await req.json();
  if (v.confirm || v.unsubscribe) {
    const unsubscribe = !!v.unsubscribe;
    return tx(async (run) => {
      const [r] = await run(
        unsubscribe
          ? "SELECT id FROM subscribers WHERE unsubscribe_token=$1 FOR UPDATE"
          : "SELECT id FROM subscribers WHERE confirmation=$1 AND expires>now() FOR UPDATE",
        [unsubscribe ? v.unsubscribe : digest(String(v.confirm))],
      );
      need(r, "Liên kết đã hết hạn hoặc đã được sử dụng.");
      await run(
        "DELETE FROM outbox WHERE subscriber_id=$1 AND sent_at IS NULL AND ($2::boolean OR scholarship_id IS NULL)",
        [r.id, unsubscribe],
      );
      if (unsubscribe) await run("DELETE FROM subscribers WHERE id=$1", [r.id]);
      else
        await run(
          "UPDATE subscribers SET category_codes=pending_codes,pending_codes=NULL,confirmation=NULL,expires=NULL,confirmed_at=now(),unsubscribe_token=COALESCE(unsubscribe_token,$2) WHERE id=$1",
          [r.id, secret()],
        );
      return {
        message: unsubscribe
          ? "Đã hủy nhận tin."
          : "Đã xác nhận nhóm học bổng quan tâm.",
      };
    });
  }
  need(v.consent === true, "Vui lòng đồng ý xử lý dữ liệu để nhận thông báo.");
  const email = String(v.email || "")
    .trim()
    .toLowerCase();
  need(
    /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) && email.length <= 150,
    "Email không hợp lệ",
  );
  await limit(q, "subscribe:" + email, 3);
  need(
    Array.isArray(v.category_codes) && v.category_codes.length,
    "Hãy chọn nhóm quan tâm",
  );
  const codes = [...new Set(v.category_codes)];
  need(
    (
      await q(
        "SELECT code FROM catalogs WHERE active AND kind='category' AND code=ANY($1::text[])",
        [codes],
      )
    ).length === codes.length,
    "Nhóm không hợp lệ",
  );
  const token = secret();
  await tx(async (run) => {
    const [r] = await run(
      "INSERT INTO subscribers(email,pending_codes,confirmation,expires) VALUES($1,$2,$3,now()+interval '24 hours') ON CONFLICT(email) DO UPDATE SET pending_codes=excluded.pending_codes,confirmation=excluded.confirmation,expires=excluded.expires RETURNING id",
      [email, codes, digest(token)],
    );
    await run(
      "DELETE FROM outbox WHERE subscriber_id=$1 AND scholarship_id IS NULL AND sent_at IS NULL",
      [r.id],
    );
    await run(
      "INSERT INTO outbox(recipient,subject,body,subscriber_id) VALUES($1,$2,$3,$4)",
      [
        email,
        "Xác nhận nhận tin học bổng FIT",
        "Xác nhận trong 24 giờ để nhận thông báo theo nhóm đã chọn.\n" +
          base() +
          "/nhan-tin#xac-nhan=" +
          token,
        r.id,
      ],
    );
  });
  return {
    message:
      "Kiểm tra email và mở liên kết xác nhận trong 24 giờ. Lần xác nhận mới sẽ thay thế lựa chọn cũ.",
  };
}
export function calendar(rows: Row[], year: number, now = new Date()) {
  const today = vietnam(now),
    start = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const chains = new Map<number, Row[]>();
  const events: Row[] = [];
  for (const s of rows) {
    if (!s.open_at || !s.deadline_at) continue;
    const open = vietnam(new Date(s.open_at)),
      deadline = vietnam(new Date(s.deadline_at));
    if (open <= year + "-12-31" && deadline >= year + "-01-01")
      events.push({
        title: s.title,
        slug: s.slug,
        open,
        deadline,
        month: open.slice(0, 4) === String(year) ? +open.slice(5, 7) : 1,
        phase: phase(s),
      });
    let root = s;
    const seen = new Set<number>();
    while (byId.has(root.cloned_from) && !seen.has(root.id)) {
      seen.add(root.id);
      root = byId.get(root.cloned_from)!;
    }
    if (!chains.has(root.id)) chains.set(root.id, []);
    chains.get(root.id)!.push(s);
  }
  const forecast: Row[] = [];
  for (const chain of chains.values()) {
    chain.sort((a, b) => +new Date(b.open_at) - +new Date(a.open_at));
    const latest = chain[0];
    if (!["HANG_NAM", "HOC_KY"].includes(latest.cycle)) continue;
    const last = vietnam(new Date(latest.open_at));
    const lastIndex = +last.slice(0, 4) * 12 + Number(last.slice(5, 7)) - 1;
    const history = chain.map((r) =>
      Number(vietnam(new Date(r.open_at)).slice(5, 7)),
    );
    const counts = history.map((m) => history.filter((n) => n === m).length);
    const expected =
      Number(latest.expected_month) ||
      history[counts.indexOf(Math.max(...counts))];
    for (let i = start + 1; i <= start + 12; i++) {
      if (
        i <= lastIndex ||
        ((i % 12) + 1 - expected) % (latest.cycle === "HOC_KY" ? 6 : 12) !== 0
      )
        continue;
      forecast.push({
        title: latest.title,
        month: (i % 12) + 1,
        year: Math.floor(i / 12),
        history: chain.length,
        category: latest.category,
      });
    }
  }
  return {
    events: events.sort((a, b) => a.open.localeCompare(b.open)),
    forecast: forecast.sort((a, b) => a.year - b.year || a.month - b.month),
  };
}
async function resources(req: Request, p: string[], staff: boolean) {
  const { q, tx } = await db();
  const admin = staff ? await actor(q) : null;
  if (req.method === "GET") {
    if (p[1]) {
      const [r] = await q(
        "SELECT filename,document FROM resources WHERE id=$1 AND (published OR $2) AND document IS NOT NULL",
        [p[1], staff],
      );
      need(r, "Tệp không có sẵn", 404);
      return new Response(new Uint8Array(r.document), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition":
            "attachment; filename*=UTF-8''" + encodeURIComponent(r.filename),
          "Cache-Control": "no-store",
        },
      });
    }
    return q(
      "SELECT id,kind,title,description,sponsor,link,deadline::text,category,year,published,filename FROM resources WHERE published OR $1 ORDER BY updated_at DESC",
      [staff],
    );
  }
  need(admin, "Vui lòng đăng nhập", 401);
  const form = await req.formData();
  const v = JSON.parse(String(form.get("data")));
  const entry = form.get("file");
  const file = entry instanceof File && entry.size ? entry : null;
  need(
    ["SAMPLE", "RESEARCH", "GRANT"].includes(v.kind) &&
      v.title?.trim() &&
      v.description?.trim(),
    "Điền tên và nội dung",
  );
  const sample = v.kind === "SAMPLE";
  need(
    !v.link || (/^https?:\/\/[^\s]+$/i.test(v.link) && URL.canParse(v.link)),
    "Liên kết phải bắt đầu bằng https:// hoặc http://",
  );
  if (sample) {
    need(
      Number.isInteger(+v.year) &&
        +v.year >= 1900 &&
        +v.year <= 2200 &&
        v.category &&
        v.cleared === true,
      "Cần năm đạt, nhóm và xác nhận quyền công bố hồ sơ đã ẩn danh.",
    );
    need(
      (
        await q(
          "SELECT 1 FROM catalogs WHERE kind='category' AND code=$1 AND (active OR EXISTS (SELECT 1 FROM resources WHERE id=$2 AND category=$1))",
          [v.category, v.id || null],
        )
      ).length,
      "Nhóm học bổng không hợp lệ.",
    );
  } else
    need(
      v.sponsor?.trim() &&
        /^\d{4}-\d{2}-\d{2}$/.test(v.deadline) &&
        Number.isFinite(Date.parse(v.deadline)) &&
        new Date(v.deadline).toISOString().slice(0, 10) === v.deadline &&
        v.link,
      "Cần đơn vị, hạn nộp và liên kết đăng ký.",
    );
  let bytes = null;
  if (file instanceof File) {
    need(
      file.size <= 5 * 1024 * 1024 && file.name.toLowerCase().endsWith(".pdf"),
      "Tệp PDF tối đa 5 MB",
    );
    bytes = Buffer.from(await file.arrayBuffer());
    need(bytes.subarray(0, 5).toString() === "%PDF-", "PDF không hợp lệ");
  }
  return tx(async (run) => {
    const prior = v.id
      ? (await run("SELECT * FROM resources WHERE id=$1 FOR UPDATE", [v.id]))[0]
      : null;
    if (v.id)
      need(prior && prior.kind === v.kind, "Không tìm thấy tài liệu", 404);
    const doc = bytes || (v.remove ? null : prior?.document);
    need(!sample || doc, "Chọn hồ sơ mẫu PDF");
    const cols = [
      v.kind,
      v.title.trim(),
      v.description.trim(),
      v.sponsor || null,
      v.link || null,
      sample ? null : v.deadline,
      sample ? v.category : null,
      sample ? v.year : null,
      v.published === true,
      file instanceof File ? file.name : doc ? prior?.filename : null,
      doc,
    ];
    const [row] = v.id
      ? await run(
          "UPDATE resources SET kind=$1,title=$2,description=$3,sponsor=$4,link=$5,deadline=$6,category=$7,year=$8,published=$9,filename=$10,document=$11,updated_at=now() WHERE id=$12 RETURNING id",
          [...cols, v.id],
        )
      : await run(
          "INSERT INTO resources(kind,title,description,sponsor,link,deadline,category,year,published,filename,document) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id",
          cols,
        );
    await run("INSERT INTO audit(admin_id,action,entity) VALUES($1,$2,$3)", [
      admin.id,
      (v.published ? "Công khai " : "Lưu nháp ") + v.kind,
      String(row.id),
    ]);
    return row;
  });
}
export async function opportunities(req: Request, p: string[]) {
  const { q } = await db();
  const staff = p[0] === "admin";
  const path = staff ? p.slice(1) : p;
  if (path[0] === "resources") return resources(req, path, staff);
  if (staff) {
    await actor(q);
    return extractNotice(req);
  }
  if (path[0] === "subscribe") return subscribe(req);
  if (path[0] === "calendar") {
    const year = Number(
      new URL(req.url).searchParams.get("year") ||
        vietnam(new Date()).slice(0, 4),
    );
    need(
      Number.isInteger(year) && year >= 1900 && year <= 2200,
      "Năm không hợp lệ",
    );
    return calendar(
      (
        await q(
          "SELECT * FROM scholarships WHERE publication='PUBLISHED' AND NOT deleted",
        )
      ).map(flatten),
      year,
    );
  }
  const profile = await req.json();
  need(
    profile.major &&
      profile.cohort &&
      /^\d+(\.\d{1,2})?$/.test(String(profile.gpa)) &&
      Number(profile.gpa) >= 0 &&
      Number(profile.gpa) <= 4 &&
      Array.isArray(profile.categories),
    "Nhập ngành, khóa và GPA từ 0 đến 4, tối đa hai chữ số thập phân.",
  );
  const options = await q(
    "SELECT kind,code,name FROM catalogs WHERE active AND kind IN ('major','cohort','category')",
  );
  const resolve = (kind: string, input: string) =>
    options.find((o) => o.kind === kind && o.name === input) ??
    options.find((o) => o.kind === kind && o.code === input);
  const major = resolve("major", profile.major);
  const cohort = resolve("cohort", profile.cohort);
  need(
    major &&
      cohort &&
      profile.categories.every((c: string) =>
        options.some((o) => o.kind === "category" && o.code === c),
      ),
    "Kiểm tra ngành, khóa và nhóm quan tâm trong danh mục hiện hành.",
  );
  const rows = (
    await q(
      "SELECT s.* FROM scholarships s WHERE publication='PUBLISHED' AND NOT deleted AND NOT closed AND (now() BETWEEN open_at AND deadline_at OR (deadline_at IS NULL AND data @> '{\"fit_intake\":true}')) AND (NULLIF(data->>'max_applications','') IS NULL OR (SELECT count(*) FROM applications a WHERE a.scholarship_id=s.id)<(data->>'max_applications')::int) ORDER BY deadline_at,id",
    )
  ).map(flatten);
  const ranked: Row[] = [];
  for (const s of rows) {
    const min = s.form_config?.gpa?.show
      ? Number(s.form_config.gpa.min || 0)
      : 0;
    if (
      min > Number(profile.gpa) ||
      (s.majors?.length &&
        !s.majors.includes(major.name) &&
        !s.majors.includes(major.code)) ||
      (s.cohorts?.length &&
        !s.cohorts.includes(cohort.name) &&
        !s.cohorts.includes(cohort.code))
    )
      continue;
    const interested = profile.categories.includes(s.category);
    const reasons = [
      interested ? "Đúng nhóm quan tâm" : "Nhóm khác",
      s.majors?.length ? "Đúng ngành" : "Mọi ngành",
      s.cohorts?.length ? "Đúng khóa" : "Mọi khóa",
      min ? "Đạt ngưỡng GPA " + min : "Không có ngưỡng GPA cấu hình",
    ];
    ranked.push({
      title: s.title,
      slug: s.slug,
      deadline_at: s.deadline_at,
      score:
        (interested ? 8 : 0) +
        (s.majors?.length ? 2 : 0) +
        (s.cohorts?.length ? 2 : 0) +
        (min ? 1 : 0),
      reasons,
    });
  }
  ranked.sort((a, b) => b.score - a.score);
  if (profile.explain && ranked.length && process.env.GEMINI_API_KEY) {
    await limit(
      q,
      "recommend:" +
        (req.headers.get(process.env.TRUST_PROXY_IP_HEADER || "__none") ||
          "local"),
      10,
    );
    await explain(ranked);
  }
  return ranked;
}
