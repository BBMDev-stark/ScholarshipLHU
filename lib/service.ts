import { isIP } from "node:net";
import { config, db, digest, flatten, Query, secret } from "./db";
import { fields, Row, statuses, time } from "./shared";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";
import { createHmac, timingSafeEqual } from "node:crypto";
export class Fault extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "INVALID_REQUEST",
  ) {
    super(message);
  }
}
export function need(
  value: unknown,
  msg: string,
  status = 400,
  code?: string,
): asserts value {
  if (!value) throw new Fault(msg, status, code);
}
export async function session(q: Query) {
  const token = (await cookies()).get("fit_session")?.value || "";
  if (!token) return;
  return (
    await q(
      "SELECT a.id,a.name,a.email,a.role FROM sessions s JOIN admins a ON a.id=s.admin_id WHERE s.token=$1 AND s.expires>now() AND a.active",
      [digest(token)],
    )
  )[0];
}
export async function actor(q: Query, full = false) {
  let a = await session(q);
  need(a, "Vui lòng đăng nhập", 401);
  need(!full || a.role === "ADMIN", "Bạn không có quyền này", 403);
  return a;
}
export async function catalogs(q: Query) {
  return q("SELECT * FROM catalogs ORDER BY kind,name");
}
export async function siteMeta(q: Query) {
  const [s, items, actor] = await Promise.all([config(q), catalogs(q), session(q)]);
  return {
    catalogs: items.filter(c => c.active), actor,
    siteKey: s.captcha ? process.env.TURNSTILE_SITE_KEY : null,
    faculty: s.faculty, ai: !!process.env.GEMINI_API_KEY,
    localMail: !process.env.DATABASE_URL && !process.env.SMTP_HOST,
    logo: s.logo || "",
  };
}
export async function scholarship(
  q: Query,
  id: string | number,
  bySlug = false,
  lock = false,
) {
  let r = (
    await q(
      "SELECT * FROM scholarships WHERE " +
        (bySlug ? "slug" : "id") +
        "=$1 AND NOT deleted" +
        (lock ? " FOR UPDATE" : ""),
      [id],
    )
  )[0];
  need(r, "Không tìm thấy học bổng", 404);
  return flatten(r);
}
export async function limit(q: Query, key: string, n: number) {
  await q(
    "DELETE FROM attempts WHERE created_at < now()-interval '10 minutes'",
  );
  await q("INSERT INTO attempts(ip) VALUES($1)", [digest(key)]);
  const [r] = await q("SELECT count(*) AS n FROM attempts WHERE ip=$1", [
    digest(key),
  ]);
  need(
    Number(r.n) <= n,
    "Quá nhiều lần thử. Vui lòng thử lại sau 10 phút.",
    429,
  );
}
export async function queue(
  q: Query,
  email: string,
  subject: string,
  body: string,
) {
  await q("INSERT INTO outbox(recipient,subject,body) VALUES($1,$2,$3)", [
    email,
    subject,
    body,
  ]);
}
function htmlMail(subject: string, body: string) {
  const escape = (v: string) =>
    v
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const url = escape(
    (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "") +
      "/tra-cuu",
  );
  return `<!doctype html><html lang="vi"><body style="margin:0;background:#f3f6f9;font-family:Arial,sans-serif;color:#113151">
 <div style="max-width:600px;margin:24px auto;background:white;border-top:5px solid #003b71">
 <div style="padding:22px 28px;border-bottom:3px solid #efb630"><img src="cid:lhu-logo" alt="Đại học Lạc Hồng" width="84" style="vertical-align:middle;margin-right:15px"><b>Cổng học bổng FIT</b></div>
 <div style="padding:26px;line-height:1.65"><h2 style="font-size:20px;color:#003b71">${escape(subject)}</h2>
 <div style="overflow-wrap:anywhere">${escape(body).replaceAll("\n", "<br>")}</div>
 <p><a href="${url}" style="background:#003b71;color:white;text-decoration:none;padding:12px 18px;display:inline-block">Tra cứu hồ sơ</a></p></div>
 <div style="padding:20px 26px;background:#003666;color:white">Khoa Công nghệ thông tin<br>Trường Đại học Lạc Hồng</div></div></body></html>`;
}
function smtpTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_PORT === "465",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
    requireTLS: !!process.env.SMTP_USER && process.env.SMTP_PORT !== "465",
    connectionTimeout: 5000,
    socketTimeout: 10000,
  });
}
export async function verifyMail(q: Query) {
  need(
    process.env.SMTP_HOST,
    "Chưa cấu hình SMTP_HOST. Thư thật chưa được bật.",
  );
  need(
    (await config(q)).smtp_from || process.env.SMTP_FROM,
    "Chưa cấu hình địa chỉ gửi.",
  );
  const transport = smtpTransport();
  try {
    await transport.verify();
    return {
      message: "Đã kết nối SMTP thành công. Chưa gửi thư cho sinh viên.",
    };
  } catch (e: any) {
    throw new Fault(
      "Không kết nối được SMTP. Kiểm tra máy chủ, cổng và tài khoản (" +
        String(e.code || "SMTP") +
        ").",
      502,
    );
  } finally {
    transport.close();
  }
}
export async function deliver() {
  const { tx, q: read } = await db();
  const sender = (await config(read)).smtp_from || process.env.SMTP_FROM;
  const demo = !process.env.DATABASE_URL && !process.env.SMTP_HOST;
  if (!process.env.SMTP_HOST && !demo) return;
  const transport = demo ? null : smtpTransport();
  for (let i = 0; i < 20; i++) {
    const sent = await tx(async (q) => {
      const [r] = await q(
        "SELECT * FROM outbox WHERE sent_at IS NULL AND cancelled_at IS NULL AND (retry_at IS NULL OR retry_at<=now()) ORDER BY subscriber_id IS NOT NULL,scholarship_id IS NOT NULL,id LIMIT 1 FOR UPDATE SKIP LOCKED",
      );
      if (!r) return false;
      if (r.subscriber_id && r.scholarship_id) {
        const [allowed] = await q(
          `SELECT s.title,s.slug,s.deadline_at,c.name,b.unsubscribe_token FROM subscribers b
          JOIN scholarships s ON s.category=ANY(b.category_codes)
          JOIN catalogs c ON c.kind='category' AND c.code=s.category AND c.active
          WHERE b.id=$1 AND s.id=$2 AND s.publication='PUBLISHED' AND NOT s.deleted AND NOT s.closed AND (s.deadline_at>=now() OR (s.deadline_at IS NULL AND s.data->>'fit_intake'='true'))
          AND ($3::int=0 OR (s.deadline_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=$3)`,
          [r.subscriber_id, r.scholarship_id, r.milestone_days],
        );
        if (!allowed) {
          await q("DELETE FROM outbox WHERE id=$1", [r.id]);
          if (r.milestone_days)
            await q(
              "DELETE FROM reminder_logs l WHERE scholarship_id=$1 AND milestone_days=$2 AND sent_count=0 AND NOT EXISTS (SELECT 1 FROM outbox WHERE scholarship_id=$1 AND milestone_days=$2)",
              [r.scholarship_id, r.milestone_days],
            );
          return true;
        }
        const mail = scholarshipMail(allowed, r.milestone_days);
        r.subject = mail.subject;
        r.body = mail.body + allowed.unsubscribe_token;
      } else if (r.subscriber_id) {
        const [pending] = await q(
          "SELECT 1 FROM subscribers WHERE id=$1 AND confirmation IS NOT NULL AND expires>now()",
          [r.subscriber_id],
        );
        if (!pending) {
          await q("DELETE FROM outbox WHERE id=$1", [r.id]);
          return true;
        }
      }
      if (transport) {
        try {
          await transport.sendMail({
            from: sender,
            to: r.recipient,
            subject: r.subject,
            text: r.body,
            ...(r.event_id
              ? {
                  html: htmlMail(r.subject, r.body),
                  attachments: [
                    {
                      filename: "lhu.png",
                      cid: "lhu-logo",
                      content: await (
                        await import("node:fs/promises")
                      ).readFile("public/lhu.png"),
                    },
                  ],
                }
              : {}),
          });
        } catch (error: any) {
          await q(
            "UPDATE outbox SET retry_at=now()+interval '5 minutes',attempts=attempts+1,last_error=$2 WHERE id=$1",
            [
              r.id,
              String(error.code || "SMTP") +
                " " +
                String(error.responseCode || ""),
            ],
          );
          return true;
        }
      } else {
        const fs = await import("node:fs/promises"),
          path = await import("node:path");
        const dir = path.join(process.env.FIT_DATA_DIR || ".data", "mail");
        await fs.mkdir(dir, { recursive: true });
        if (r.event_id)
          await fs.writeFile(
            path.join(dir, r.id + ".html"),
            htmlMail(r.subject, r.body).replace(
              "cid:lhu-logo",
              "data:image/png;base64," +
                (await fs.readFile("public/lhu.png")).toString("base64"),
            ),
            { mode: 0o600 },
          );
        await fs.writeFile(
          path.join(dir, r.id + ".txt"),
          "To: " + r.recipient + "\nSubject: " + r.subject + "\n\n" + r.body,
          { mode: 0o600 },
        );
      }
      if (r.scholarship_id)
        await q(
          "UPDATE reminder_logs SET sent_count=sent_count+1,sent_at=now() WHERE scholarship_id=$1 AND milestone_days=$2",
          [r.scholarship_id, r.milestone_days],
        );
      await q(
        "UPDATE outbox SET sent_at=now(),body=$2,subject=$3,retry_at=NULL,last_error=NULL,attempts=attempts+1,channel=$4 WHERE id=$1",
        [r.id, "", r.subject, demo ? "demo" : "smtp"],
      );
      return true;
    });
    if (!sent) break;
  }
}
export function scholarshipMail(s: Row, days: number) {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(
    /\/$/,
    "",
  );
  const subject =
    (days ? "Còn " + days + " ngày nộp hồ sơ · " : "Học bổng mới · ") + s.title;
  const body = [
    subject,
    "Nhóm: " + s.name,
    s.deadline_at
      ? "Hạn nộp: " + time(s.deadline_at) + " (giờ Việt Nam)"
      : "Chưa công bố hạn nộp",
    base + "/hoc-bong/" + s.slug,
    "Hủy nhận tin: " + base + "/nhan-tin#huy=",
  ].join("\n");
  return { subject, body };
}
export function template(t: string, v: Row) {
  return t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
}
export async function upload(
  q: Query,
  file: File,
  field: string,
  sid: number | null,
  aid: number | null,
) {
  need(
    file.size > 0 && file.size <= 5 * 1024 * 1024,
    "Mỗi tệp phải từ 1 byte đến 5 MB",
  );
  const b = Buffer.from(await file.arrayBuffer());
  const mime =
    b.subarray(0, 5).toString() === "%PDF-"
      ? "application/pdf"
      : b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "image/png"
        : b.subarray(0, 3).toString("hex") === "ffd8ff"
          ? "image/jpeg"
          : "";
  const ext = file.name.split(".").pop()?.toLowerCase();
  need(
    mime &&
      ((ext === "pdf" && mime === "application/pdf") ||
        (ext === "png" && mime === "image/png") ||
        (["jpg", "jpeg"].includes(ext || "") && mime === "image/jpeg")),
    "Chỉ nhận minh chứng PDF, JPG hoặc PNG đúng định dạng",
  );
  await q(
    "INSERT INTO files(scholarship_id,application_id,field,name,mime,bytes) VALUES($1,$2,$3,$4,$5,$6)",
    [sid, aid, field, file.name.slice(-200), mime, b],
  );
}
export async function fileLink(q: Query, id: number) {
  let [r] = await q("SELECT data->>'sign_key' AS k FROM settings WHERE id=1");
  if (!r.k) {
    [r] = await q(
      "UPDATE settings SET data=jsonb_set(data,'{sign_key}',to_jsonb(COALESCE(data->>'sign_key',$1)::text)) WHERE id=1 RETURNING data->>'sign_key' AS k",
      [secret()],
    );
  }
  const exp = Date.now() + 300000;
  const sig = createHmac("sha256", r.k)
    .update(id + ":" + exp)
    .digest("hex");
  return "/api/files/" + id + "?expires=" + exp + "&sig=" + sig;
}
export async function validLink(q: Query, id: number, u: URL) {
  const exp = Number(u.searchParams.get("expires")),
    s = u.searchParams.get("sig") || "";
  if (!/^[a-f0-9]{64}$/.test(s) || exp < Date.now() || !Number.isFinite(exp))
    return false;
  const c = await config(q);
  if (!c.sign_key) return false;
  return timingSafeEqual(
    Buffer.from(s, "hex"),
    createHmac("sha256", c.sign_key)
      .update(id + ":" + exp)
      .digest(),
  );
}
export async function handleForm(req: Request, id: string, token?: string) {
  const { q, tx } = await db();
  const settings = await config(q);
  const header = process.env.TRUST_PROXY_IP_HEADER;
  const client = header && req.headers.get(header)?.split(",")[0].trim();
  const action = id === "supplement" ? "supplement:" : "submit:";
  // Without a trusted proxy there is no per-client address. Keep a coarse
  // request ceiling before parsing uploads, then limit each application.
  if (!token) {
    if (client) await limit(q, action + client, 5);
    else await limit(q, action + "shared-uploads", 300);
  }
  const form = await req.formData();
  if (!token && id !== "supplement" && settings.captcha) {
    need(process.env.TURNSTILE_SECRET, "Chưa cấu hình CAPTCHA", 503);
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: process.env.TURNSTILE_SECRET,
          response: String(form.get("captcha") || ""),
        }),
      },
    );
    need((await res.json()).success, "Vui lòng xác nhận CAPTCHA");
  }
  let v: Row;
  try {
    v = JSON.parse(String(form.get("data")));
  } catch {
    throw new Fault("Hồ sơ không hợp lệ");
  }
  need(v && typeof v === "object" && !Array.isArray(v), "Thiếu dữ liệu hồ sơ");
  if (!token && !client) {
    const student = String(v.student_id ?? "").trim();
    const key = /^\d{9}$/.test(student)
      ? student + ":" + (id === "supplement" ? "extra" : Number(id))
      : "invalid";
    await limit(q, action + "application:" + key, 5);
  }
  return tx(async (run) => {
    const old = token
      ? (
          await run("SELECT * FROM applications WHERE token=$1 FOR UPDATE", [
            digest(token),
          ])
        )[0]
      : id === "supplement"
        ? (
            await run(
              "SELECT * FROM applications WHERE code=$1 AND student_id=$2 AND email=$3 AND status='NEED_MORE' FOR UPDATE",
              [v.code, v.student_id, String(v.email).trim().toLowerCase()],
            )
          )[0]
        : undefined;
    if (id === "supplement")
      need(old, "Không tìm thấy yêu cầu bổ sung phù hợp", 404);
    if (token) need(old, "Liên kết không hợp lệ", 404);
    const s = await scholarship(run, old?.scholarship_id || id, false, true);
    Object.assign(s, old?.data.form_snapshot || {});
    const supplement = !!old && old.status === "NEED_MORE";
    need(
      s.publication === "PUBLISHED" &&
        (supplement ||
          (!s.closed &&
            ((s.fit_intake && !s.deadline_at) ||
              (Date.now() >= +new Date(s.open_at) &&
                Date.now() <= +new Date(s.deadline_at))))),
      "Đợt đăng ký đã đóng hoặc chưa mở",
    );
    if (supplement) {
      const permitted = new Set([
        "files",
        ...(s.questions || [])
          .filter((x: Row) => x.type === "FILE")
          .map((x: Row) => x.id),
      ]);
      const incoming = Array.from(form.entries()).filter(
        (entry): entry is [string, File] =>
          typeof entry[1] !== "string" && entry[1].size > 0,
      );
      need(
        incoming.length > 0 && incoming.length <= 5,
        "Mỗi lần bổ sung cần từ 1 đến 5 tệp",
      );
      for (const [key, file] of incoming) {
        need(permitted.has(key), "Mục minh chứng không hợp lệ");
        await upload(
          run,
          file,
          key === "files" ? "supplement" : key,
          null,
          old.id,
        );
      }
      await run(
        "UPDATE applications SET updated_at=now(),status='REVIEWING',public_status='REVIEWING',public_note='Đã nhận minh chứng bổ sung.',note_to_student='Đã nhận minh chứng bổ sung.' WHERE id=$1",
        [old.id],
      );
      await run(
        "INSERT INTO status_logs(application_id,previous,current,note) VALUES($1,'NEED_MORE','REVIEWING','Sinh viên đã bổ sung minh chứng')",
        [old.id],
      );
      await run(
        "UPDATE outbox SET cancelled_at=now(),body='' WHERE sent_at IS NULL AND event_id IN (SELECT id FROM student_events WHERE application_id=$1)",
        [old.id],
      );
      const [event] = await run(
        "INSERT INTO student_events(application_id,status,note) VALUES($1,'REVIEWING','Đã nhận minh chứng bổ sung.') RETURNING status,note,created_at as at",
        [old.id],
      );
      return { code: old.code, status: "REVIEWING", event };
    }
    const d: Row = {};
    for (const k of Object.keys(fields))
      if (k !== "files") d[k] = String(v[k] ?? "").trim();
    d.full_name = d.full_name.replace(/(^|\s)\p{L}/gu, (x: string) =>
      x.toLocaleUpperCase("vi"),
    );
    d.email = d.email.toLowerCase();
    need(/^\d{9}$/.test(d.student_id), "MSSV phải có 9 chữ số");
    need(
      d.full_name.length >= 2 && d.full_name.length <= 100,
      "Họ tên phải có từ 2–100 ký tự",
    );
    need(/^0[35789]\d{8}$/.test(d.phone), "Số điện thoại không hợp lệ");
    need(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) && d.email.length <= 150,
      "Email không hợp lệ",
    );
    if (old)
      need(
        d.student_id === old.student_id && d.email === old.email,
        "Không thể thay đổi thông tin tra cứu",
      );
    for (const k of ["class_name", "faculty", "major", "cohort"])
      need(d[k] && d[k].length <= 100, "Vui lòng nhập " + fields[k]);
    need(d.class_name.length <= 20, "Lớp tối đa 20 ký tự");
    need(
      d.faculty === "Công nghệ thông tin" || old?.data.faculty === d.faculty,
      "Khoa không hợp lệ",
    );
    const cat = await catalogs(run);
    for (const k of ["major", "cohort"])
      need(
        cat.some((c) => c.kind === k && c.active && c.name === d[k]) ||
          old?.data[k] === d[k],
        "Giá trị không hợp lệ: " + fields[k],
      );
    for (const k of ["major", "cohort"]) {
      need(
        !s[k + "s"]?.length ||
          s[k + "s"].includes(d[k]) ||
          old?.data[k] === d[k],
        "Học bổng không áp dụng cho " + fields[k].toLowerCase() + " đã chọn",
      );
    }
    need(
      !d.dob ||
        (/^\d{4}-\d\d-\d\d$/.test(d.dob) &&
          Number.isFinite(Date.parse(d.dob)) &&
          new Date(d.dob).toISOString().slice(0, 10) === d.dob),
      "Ngày sinh không hợp lệ",
    );
    need(
      !d.gender || ["Nam", "Nữ", "Khác"].includes(d.gender),
      "Giới tính không hợp lệ",
    );
    const cfg = s.form_config || {};
    for (const k of ["gpa", "conduct_score", "circumstance"]) {
      if (!cfg[k]?.show) {
        delete d[k];
        continue;
      }
      need(!cfg[k].required || d[k] !== "", "Thiếu " + fields[k]);
      if (d[k] !== "" && k !== "circumstance")
        need(
          (k === "gpa" ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(d[k]) &&
            Number(d[k]) >= Number(cfg[k].min || 0) &&
            Number(d[k]) <= (k === "gpa" ? 4 : 100),
          "Giá trị không hợp lệ: " + fields[k],
        );
    }
    need((d.circumstance || "").length <= 2000, "Hoàn cảnh tối đa 2.000 ký tự");
    need(v.consent === true, "Cần đồng ý xử lý dữ liệu cá nhân");
    d.consent = true;
    d.form_snapshot = {
      form_config: s.form_config || {},
      questions: s.questions || [],
    };
    d.answers = {};
    d.labels = {};
    if (old && Array.isArray(v.remove_files)) {
      for (const fileId of v.remove_files) {
        await run("DELETE FROM files WHERE application_id=$1 AND id=$2", [
          old.id,
          fileId,
        ]);
      }
    }
    const existing = old
      ? await run("SELECT field FROM files WHERE application_id=$1", [old.id])
      : [];
    const uploads: { field: string; file: File }[] = [];
    function filesFor(k: string, required: boolean, max: number) {
      const fs = form
        .getAll(k)
        .filter((x): x is File => typeof x !== "string" && x.size > 0);
      const count = fs.length + existing.filter((x) => x.field === k).length;
      need(!required || count > 0, "Thiếu tệp minh chứng");
      need(count <= max, "Vượt số lượng tệp cho phép");
      fs.forEach((file) => uploads.push({ field: k, file }));
    }
    if (cfg.files?.show)
      filesFor(
        "files",
        cfg.files?.required,
        Math.min(5, Number(cfg.files?.max_files || 5)),
      );
    for (const question of s.questions || []) {
      const k = question.id;
      d.labels[k] = question.label;
      if (question.type === "FILE") {
        filesFor(k, question.required, 5);
        continue;
      }
      let a = v.answers?.[k] ?? "";
      need(
        !question.required ||
          (Array.isArray(a) ? a.length : String(a).trim().length),
        "Thiếu câu trả lời: " + question.label,
      );
      if (question.tracks)
        need(
          question.tracks[a]?.includes?.(d.major),
          "Ngành và chương trình đào tạo không phù hợp",
        );
      if (question.type === "MULTI") {
        need(
          (a === "" || Array.isArray(a)) &&
            (!a || a.every((x: string) => question.options.includes(x))),
          "Lựa chọn không hợp lệ",
        );
      } else if (question.type === "SELECT" && a)
        need(question.options.includes(a), "Lựa chọn không hợp lệ");
      else
        need(
          typeof a === "string" && a.length <= 2000,
          "Câu trả lời không hợp lệ",
        );
      d.answers[k] = a;
    }
    need(
      existing.filter((f) => f.field !== "supplement").length +
        uploads.length <=
        5,
      "Mỗi đơn tối đa 5 tệp ban đầu",
    );
    let aid = old?.id,
      code = old?.code;
    if (old) {
      if (old.result_pending)
        await run(
          "INSERT INTO status_logs(application_id,previous,current,note) VALUES($1,$2,$3,'Sinh viên sửa hồ sơ trước công bố, cần xét lại')",
          [old.id, old.status, old.public_status],
        );
      await run(
        "UPDATE applications SET data=$1,updated_at=now(),status=CASE WHEN result_pending THEN public_status ELSE status END,note_to_student=CASE WHEN result_pending THEN public_note ELSE note_to_student END,result_pending=false WHERE id=$2",
        [d, aid],
      );
    } else {
      need(
        !(
          await run(
            "SELECT id FROM applications WHERE scholarship_id=$1 AND student_id=$2",
            [s.id, d.student_id],
          )
        ).length,
        "Bạn đã đăng ký học bổng này. Vui lòng tra cứu đơn.",
        409,
        "DUPLICATE_APPLICATION",
      );
      if (s.max_applications)
        need(
          Number(
            (
              await run(
                "SELECT count(*) AS n FROM applications WHERE scholarship_id=$1",
                [s.id],
              )
            )[0].n,
          ) < s.max_applications,
          "Đã đủ số lượng hồ sơ",
        );
      const t = secret();
      code =
        "HB" +
        new Date().getFullYear() +
        "-" +
        secret().slice(0, 8).toUpperCase();
      aid = (
        await run(
          "INSERT INTO applications(scholarship_id,student_id,email,code,token,data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
          [
            s.id,
            d.student_id,
            d.email,
            code,
            digest(t),
            d,
            client && isIP(client) ? client : null,
          ],
        )
      )[0].id;
      const url = process.env.APP_URL || "http://localhost:3000";
      await queue(
        run,
        d.email,
        "Xác nhận đăng ký " + code,
        template(settings.confirmation, { code, title: s.title }) +
          "\nSửa đơn: " +
          url +
          "/sua-don/" +
          t +
          "\nTra cứu: " +
          url +
          "/tra-cuu",
      );
    }
    for (const f of uploads) await upload(run, f.file, f.field, null, aid);
    return { code };
  });
}
