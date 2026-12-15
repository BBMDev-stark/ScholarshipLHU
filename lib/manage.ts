import { expose, release, notifyEvent } from "./results";
import bcrypt from "bcryptjs";
import { announce } from "./opportunities";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import sanitize from "sanitize-html";
import { config, db, flatten, Query, secret } from "./db";
import { fields, Row, statuses } from "./shared";
import {
  actor,
  catalogs,
  fileLink,
  need,
  scholarship,
  upload,
  verifyMail,
} from "./service";
const applicationSummary = `SELECT a.id,a.code,a.student_id,a.status,a.result_pending,a.created_at,a.updated_at,
 EXISTS(SELECT 1 FROM applications other WHERE other.student_id=a.student_id AND other.email<>a.email) AS conflict,
 a.data->>'full_name' AS full_name,a.data->>'class_name' AS class_name,a.data->>'gpa' AS gpa,
 s.title,s.year,s.id AS scholarship_id FROM applications a JOIN scholarships s ON s.id=a.scholarship_id`;

async function inbox(q: Query, params: URLSearchParams, exporting = false) {
  const state = params.get("status") || "";
  const year = params.get("year") || "";
  const scholarship = params.get("scholarship") || "";
  const term = (params.get("q") || "").trim();
  const cls = (params.get("class") || "").trim();
  const page = Number(params.get("page") || 1);
  need(Number.isSafeInteger(page) && page > 0, "Số trang không hợp lệ");
  need(
    !state ||
      ["pending", "unpublished", "decided"].includes(state) ||
      Object.hasOwn(statuses, state),
    "Trạng thái không hợp lệ",
  );
  const conditions = ["NOT s.deleted", "NOT (s.data ? 'archived_demo')"],
    values: string[] = [];
  const add = (expr: string, value: string) => {
    values.push(value);
    conditions.push(expr.replace("?", "$" + values.length));
  };
  if (year) add("s.year=?", year);
  if (scholarship) add("s.id::text=?", scholarship);
  if (cls) add("strpos(lower(a.data->>'class_name'),lower(?))>0", cls);
  if (term)
    add(
      "strpos(lower(concat_ws(' ',a.code,a.student_id,a.data->>'full_name',a.email)),lower(?))>0",
      term,
    );
  if (params.get("recent") === "7")
    conditions.push(
      "a.created_at >= ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 6) AT TIME ZONE 'Asia/Ho_Chi_Minh'",
    );
  const size = Number(params.get("size") || 20);
  need([10, 20, 50, 100].includes(size), "Kích thước trang không hợp lệ");
  const [counts] = await q(
    "SELECT count(*)::int AS total, count(*) FILTER (WHERE a.status='RECEIVED')::int AS received, count(*) FILTER (WHERE a.status='NEED_MORE')::int AS supplement, count(*) FILTER (WHERE a.status='REVIEWING')::int AS reviewing, count(*) FILTER (WHERE a.status IN ('APPROVED','REJECTED'))::int AS decided, count(*) FILTER (WHERE a.result_pending)::int AS unpublished FROM applications a JOIN scholarships s ON s.id=a.scholarship_id WHERE " +
      conditions.join(" AND "),
    [...values],
  );
  if (state === "unpublished") conditions.push("a.result_pending");
  else if (state === "pending")
    conditions.push("a.status IN ('RECEIVED','REVIEWING')");
  else if (state === "decided")
    conditions.push("a.status IN ('APPROVED','REJECTED')");
  else if (state) add("a.status=?", state);
  const where = " WHERE " + conditions.join(" AND ");
  const [count] = await q(
    "SELECT count(*)::int AS total FROM applications a JOIN scholarships s ON a.scholarship_id=s.id" +
      where,
    values,
  );

  const pages = Math.max(1, Math.ceil(count.total / size)),
    current = Math.min(page, pages);
  const order = params.get("order") === "oldest" ? "ASC" : "DESC";
  const rows = await q(
    (!exporting && params.get("sequence") === "1"
      ? "SELECT a.id FROM applications a JOIN scholarships s ON a.scholarship_id=s.id"
      : applicationSummary) +
      where +
      ` ORDER BY a.created_at ${order},a.id ${order}` +
      (exporting || params.get("sequence") === "1"
        ? ""
        : ` LIMIT ${size} OFFSET ${(current - 1) * size}`),
    values,
  );
  return { rows, counts, size, total: count.total, page: current, pages };
}

export async function report(q: Query, year: string) {
  const rows = (
    await q(
      "SELECT * FROM scholarships WHERE year=$1 AND NOT deleted AND NOT (data ? 'archived_demo')",
      [year],
    )
  ).map(flatten);
  const apps = await q(
    "SELECT a.student_id,a.scholarship_id,a.status,a.public_status,a.result_pending,a.created_at,s.category,s.deadline_at FROM applications a JOIN scholarships s ON s.id=a.scholarship_id WHERE s.year=$1 AND NOT s.deleted AND NOT (s.data ? 'archived_demo')",
    [year],
  );
  const approved = apps.filter((a) => a.status === "APPROVED"),
    unique = (a: Row[]) => new Set(a.map((a) => a.student_id)).size;
  const confirmed = apps.filter((a) => a.public_status === "APPROVED");
  const amounts = new Map(rows.map((s) => [s.id, Number(s.amount_value || 0)]));
  const published = rows.filter((s) => s.published_at),
    dated = apps.filter(
      (a) =>
        a.deadline_at && +new Date(a.deadline_at) >= +new Date(a.created_at),
    ),
    late = dated.filter(
      (a) =>
        a.deadline_at &&
        +new Date(a.deadline_at) - +new Date(a.created_at) <= 7 * 86400000,
    );
  const dayFormat = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
  const perDay = new Map<string, number>();
  for (const app of apps) {
    const day = dayFormat.format(new Date(app.created_at));
    perDay.set(day, (perDay.get(day) || 0) + 1);
  }
  const now = Date.now();
  const days = Array.from({ length: 30 }, (_, i) => {
    const day = dayFormat.format(new Date(now - (29 - i) * 86400000));
    return { day, count: perDay.get(day) || 0 };
  });
  return {
    year,
    open: rows.filter(
      (s) =>
        s.publication === "PUBLISHED" &&
        !s.closed &&
        ((s.fit_intake && !s.deadline_at) ||
          (+new Date(s.open_at) <= Date.now() &&
            +new Date(s.deadline_at) >= Date.now())),
    ).length,
    total: apps.length,
    unpublished: apps.filter((a) => a.result_pending).length,
    byStatus: Object.fromEntries(
      Object.keys(statuses).map((key) => [
        key,
        apps.filter((app) => app.status === key).length,
      ]),
    ),
    new7: days.slice(-7).reduce((sum, day) => sum + day.count, 0),
    persons: unique(apps),
    awarded: unique(approved),
    rejected: unique(apps.filter((a) => a.status === "REJECTED")),
    views: rows.reduce((n, s) => n + s.views, 0),
    confirmed: unique(confirmed),
    value: confirmed.reduce(
      (n, a) => n + (amounts.get(a.scholarship_id) || 0),
      0,
    ),
    unpriced: confirmed.filter((a) => !amounts.get(a.scholarship_id)).length,
    late: late.length,
    early: dated.length - late.length,
    undated: apps.length - dated.length,
    hardship: unique(apps.filter((a) => a.category === "KHO_KHAN")),
    categories: (await catalogs(q))
      .filter((c) => c.kind === "category")
      .map((c) => ({
        name: c.name,
        scholarships: published.filter((s) => s.category === c.code).length,
        applications: apps.filter((a) => a.category === c.code).length,
      })),
    days,
    closing: rows.filter(
      (s) =>
        s.publication === "PUBLISHED" &&
        !s.closed &&
        +new Date(s.open_at) <= Date.now() &&
        +new Date(s.deadline_at) >= Date.now() &&
        +new Date(s.deadline_at) - Date.now() <= 14 * 86400000,
    ),
    duration: published.map((s) => ({
      title: s.title,
      days: s.announced_at
        ? Math.floor(
            (+new Date(s.announced_at) - +new Date(s.published_at)) / 86400000,
          )
        : null,
    })),
  };
}
export async function workbook(name: string, rows: Row[]) {
  const w = new ExcelJS.Workbook();
  const sheet = w.addWorksheet(name);
  const keys = [...new Set(rows.flatMap(Object.keys))];
  sheet.columns = keys.map((k) => ({ header: k, key: k, width: 26 }));
  sheet.addRows(rows);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF143B63" },
  };
  return new Response(new Uint8Array(await w.xlsx.writeBuffer()), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="fit-report.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
export async function adminRoute(req: Request, p: string[]) {
  const { q, tx } = await db(),
    m = req.method,
    u = new URL(req.url),
    catalogKind = new Map([
      ["categories", "category"],
      ["majors", "major"],
      ["cohorts", "cohort"],
      ["classes", "class"],
    ]).get(p[0]),
    key = catalogKind ? "catalogs" : p[0],
    id = p[1],
    sub = p[2];
  const full =
    [
      "admins",
      "settings",
      "catalogs",
      "audit",
      "outbox",
      "results",
      "reminders",
      "application-export",
      "report",
      "retention",
    ].includes(key) ||
    ["export", "files.zip"].includes(sub) ||
    m === "DELETE";
  const a = await actor(q, full);
  const audit = (r: Query, verb: string, e: string) =>
    r("INSERT INTO audit(admin_id,action,entity) VALUES($1,$2,$3)", [
      a.id,
      verb,
      e,
    ]);
  if (key === "settings" && id === "verify-mail" && m === "POST")
    return verifyMail(q);
  if (m === "GET") {
    if (key === "results") return release(q, id);
    if (key === "application-export") {
      const { rows } = await inbox(q, u.searchParams, true);
      return workbook(
        "Hồ sơ đăng ký",
        rows.map((r, i) => ({
          STT: i + 1,
          "Mã hồ sơ": r.code,
          "Sinh viên": r.full_name,
          MSSV: r.student_id,
          Lớp: r.class_name,
          GPA: r.gpa,
          "Học bổng": r.title,
          "Năm học": r.year,
          "Ngày nộp": new Date(r.created_at).toLocaleString("vi-VN", {
            timeZone: "Asia/Ho_Chi_Minh",
          }),
          "Trạng thái": statuses[r.status],
          "Công bố": r.result_pending
            ? "Chờ công bố"
            : ["APPROVED", "REJECTED"].includes(r.status)
              ? "Đã công bố"
              : "",
        })),
      );
    }
    if (key === "applications" && !id) return inbox(q, u.searchParams);
    if (key === "application-count") {
      const [row] = await q(
        "SELECT count(*)::int AS received FROM applications a JOIN scholarships s ON a.scholarship_id=s.id WHERE NOT s.deleted AND NOT (s.data ? 'archived_demo') AND a.status='RECEIVED'",
      );
      return row;
    }
    if (key === "application-options")
      return q(
        "SELECT id,title,year FROM scholarships WHERE NOT deleted AND NOT (data ? 'archived_demo') ORDER BY year DESC,title,id",
      );
    if (key === "dashboard" || key === "report") {
      const r = await report(
        q,
        u.searchParams.get("academic_year") || "2026-2027",
      );
      if (key === "dashboard") {
        const years = await q(
          "SELECT DISTINCT year FROM scholarships WHERE NOT deleted ORDER BY year DESC",
        );
        return {
          ...r,
          recent: await q(
            applicationSummary +
              " WHERE NOT s.deleted AND NOT (s.data ? 'archived_demo') AND s.year=$1 ORDER BY a.created_at DESC,a.id DESC LIMIT 5",
            [r.year],
          ),
          years: years.map((x) => x.year),
        };
      }
      return workbook("Báo cáo năm học", [
        {
          "Năm học": r.year,
          "Tổng học bổng đã đăng": r.duration.length,
          "Số đơn": r.total,
          "Sinh viên đăng ký": r.persons,
          "Lượt xem": r.views,
          "Sinh viên đạt": r.confirmed,
          "Đạt theo xét duyệt nội bộ": r.awarded,
          "Đơn chưa phân loại hạn": r.undated,
          "Giá trị VNĐ": r.value,
          "Suất chưa quy đổi": r.unpriced,
          "Nộp 7 ngày cuối": r.late,
          "Nộp sớm": r.early,
          "SV nộp nhóm khó khăn": r.hardship,
        },
        ...r.categories.map((c) => ({
          Nhóm: c.name,
          "Đợt đã đăng": c.scholarships,
          "Số đơn": c.applications,
        })),
        ...r.duration.map((d) => ({
          "Học bổng": d.title,
          "Ngày xử lý": d.days ?? "Chưa công bố",
        })),
      ]);
    }
    if (key === "scholarships") {
      if (!id)
        return (
          await q(
            "SELECT * FROM scholarships WHERE NOT deleted ORDER BY created_at DESC",
          )
        ).map(flatten);
      const s = await scholarship(q, id);
      if (!sub)
        return {
          ...s,
          attachments: await q(
            "SELECT id,name FROM files WHERE scholarship_id=$1",
            [id],
          ),
        };
      const apps = await q(
        "SELECT a.*,EXISTS(SELECT 1 FROM applications b WHERE b.student_id=a.student_id AND b.email<>a.email) AS conflict FROM applications a WHERE scholarship_id=$1 ORDER BY created_at DESC",
        [id],
      );
      if (sub === "applications") return apps.map(({ token, ...r }) => r);
      if (sub === "export") {
        await audit(q, "Xuất Excel hồ sơ", id);
        const rows = apps.map((a) => {
          const r: Row = {
            "Mã đơn": a.code,
            "Ngày nộp": new Date(a.created_at).toISOString(),
            "Trạng thái": statuses[a.status],
            "Công bố": a.result_pending
              ? "Chờ công bố"
              : statuses[a.public_status],
            "Ghi chú nội bộ": a.note_internal,
            "Ghi chú sinh viên": a.note_to_student,
            "Đồng ý lúc": new Date(a.consent_at).toISOString(),
          };
          for (const [k, label] of Object.entries(fields))
            if (k !== "files") r[label] = a.data[k] ?? "";
          for (const [k, v] of Object.entries(a.data.answers || {}))
            r[(a.data.labels?.[k] || k) + " (" + k + ")"] = Array.isArray(v)
              ? v.join(", ")
              : v;
          return r;
        });
        const fs = await q(
          "SELECT a.code,f.field,f.name FROM files f JOIN applications a ON a.id=f.application_id WHERE a.scholarship_id=$1",
          [id],
        );
        rows.forEach((r, i) => {
          for (const f of fs.filter((f) => f.code === r["Mã đơn"])) {
            const k =
              "Tệp " +
              (apps[i].data.labels?.[f.field] ||
                (f.field === "supplement" ? "bổ sung" : "minh chứng"));
            r[k] = [r[k], f.name].filter(Boolean).join(", ");
          }
        });
        return workbook(
          "Danh sách đơn",
          rows.length ? rows : [{ "Mã đơn": "", MSSV: "" }],
        );
      }
      if (sub === "files.zip") {
        await audit(q, "Tải ZIP minh chứng", id);
        const zip = new JSZip();
        for (const f of await q(
          "SELECT f.*,a.code FROM files f JOIN applications a ON a.id=f.application_id WHERE a.scholarship_id=$1",
          [id],
        ))
          zip.file(
            f.code + "/" + f.id + "-" + f.name.replace(/[^\p{L}\d ._-]/gu, "_"),
            Buffer.from(f.bytes),
          );
        return new Response(
          new Uint8Array(await zip.generateAsync({ type: "nodebuffer" })),
          {
            headers: {
              "Content-Type": "application/zip",
              "Content-Disposition": 'attachment; filename="minh-chung.zip"',
            },
          },
        );
      }
    }
    if (key === "applications") {
      const [r] = await q(
        "SELECT a.*,s.title,s.data->>'eligibility' AS eligibility FROM applications a JOIN scholarships s ON s.id=a.scholarship_id WHERE a.id=$1",
        [id],
      );
      need(r, "Không tìm thấy đơn", 404);
      delete r.token;
      const fs = await q(
        "SELECT id,name,field FROM files WHERE application_id=$1",
        [id],
      );
      for (const f of fs) f.url = await fileLink(q, f.id);
      return {
        ...r,
        files: fs,
        logs: await q(
          "SELECT l.*,a.name FROM status_logs l LEFT JOIN admins a ON a.id=l.admin_id WHERE application_id=$1 ORDER BY l.id DESC",
          [id],
        ),
      };
    }
    if (key === "catalogs") {
      const rows = await catalogs(q);
      if (!catalogKind) return rows;
      const matches = rows.filter(
        (c) => c.kind === catalogKind && (!id || c.code === id),
      );
      if (id) need(matches.length, "Không tìm thấy danh mục", 404);
      return id ? matches[0] : matches;
    }
    if (key === "admins")
      return q("SELECT id,email,name,role,active FROM admins ORDER BY id");
    if (key === "audit")
      return q(
        "SELECT l.*,a.name FROM audit l JOIN admins a ON a.id=l.admin_id ORDER BY l.id DESC LIMIT 200",
      );
    if (key === "settings") {
      const { sign_key, ...s } = await config(q);
      return {
        ...s,
        milestones: s.milestones || "60, 30, 7",
        smtp_host: process.env.SMTP_HOST || "",
        smtp_from: s.smtp_from || process.env.SMTP_FROM || "",
      };
    }
    if (key === "reminders")
      return {
        subscribers: (
          await q(
            "SELECT count(*) AS n FROM subscribers WHERE cardinality(category_codes)>0",
          )
        )[0].n,
        logs: await q(
          "SELECT l.*,s.title FROM reminder_logs l JOIN scholarships s ON s.id=l.scholarship_id ORDER BY l.sent_at DESC NULLS LAST,s.id DESC LIMIT 50",
        ),
      };
    if (key === "outbox")
      return q(
        "SELECT o.id,recipient,subject,o.created_at,sent_at,retry_at,channel,attempts,last_error,cancelled_at,event_id, (event_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM outbox n WHERE n.event_id=o.event_id AND n.id>o.id) AND NOT EXISTS(SELECT 1 FROM student_events e JOIN student_events newer ON newer.application_id=e.application_id AND newer.id>e.id WHERE e.id=o.event_id)) AS current_event FROM outbox o ORDER BY (sent_at IS NULL AND cancelled_at IS NULL) DESC,id DESC LIMIT 50 OFFSET $1",
        [Math.max(0, Number(u.searchParams.get("page")) || 0) * 50],
      );
  }
  if (key === "catalogs" && id === "import") {
    const f = (await req.formData()).get("file");
    need(
      f instanceof File && f.size <= 5000000,
      "Chọn bảng tính .xlsx dưới 5 MB",
    );
    const w = new ExcelJS.Workbook();
    try {
      await w.xlsx.load(await f.arrayBuffer());
    } catch {
      need(false, "Không đọc được bảng tính .xlsx");
    }
    const names: string[] = [];
    w.worksheets[0]?.eachRow((r) => {
      const n = r.getCell(1).text.trim();
      if (n && n !== "Lớp") names.push(n);
    });
    need(names.length, "Không tìm thấy tên lớp ở cột A");
    await tx(async (run) => {
      for (const n of names)
        await run(
          "INSERT INTO catalogs VALUES('class',$1,$1,true) ON CONFLICT DO NOTHING",
          [n],
        );
      await audit(run, "Nhập danh mục lớp", String(names.length));
    });
    return { count: names.length };
  }
  if (key === "scholarships" && sub === "attachments") {
    const f = (await req.formData()).get("file");
    need(f instanceof File, "Thiếu tệp");
    await upload(q, f, "attachment", Number(id), null);
    return { ok: true };
  }
  const bundle =
    key === "scholarships" &&
    req.headers.get("content-type")?.startsWith("multipart/form-data")
      ? await req.formData()
      : null;
  const v =
    m === "DELETE"
      ? {}
      : bundle
        ? JSON.parse(String(bundle.get("data")))
        : await req.json();
  return tx(async (run) => {
    if (key === "outbox" && m === "POST" && sub === "result") {
      const [record] = await run(
        "SELECT * FROM applications WHERE id=$1 FOR UPDATE",
        [id],
      );
      need(
        record &&
          !record.result_pending &&
          ["APPROVED", "REJECTED", "NEED_MORE"].includes(record.public_status),
        "Chỉ gửi lại kết quả công khai hiện tại",
        409,
      );
      need(
        +new Date(v.updated_at) === +new Date(record.updated_at),
        "Hồ sơ vừa thay đổi. Vui lòng tải lại.",
        409,
      );
      const [event] = await run(
        "SELECT e.id,e.status,e.note,s.title FROM student_events e JOIN scholarships s ON s.id=$2 WHERE e.application_id=$1 AND NOT s.deleted ORDER BY e.id DESC LIMIT 1",
        [id, record.scholarship_id],
      );
      need(
        event && event.status === record.public_status,
        "Không tìm thấy kết quả công khai",
        409,
      );
      const [pending] = await run(
        "SELECT id FROM outbox WHERE event_id=$1 AND cancelled_at IS NULL AND (sent_at IS NULL OR created_at>now()-interval '30 seconds')",
        [event.id],
      );
      need(
        !pending,
        "Đã có thư đang chờ hoặc vừa gửi. Kiểm tra Email giao dịch.",
        409,
      );
      await notifyEvent(
        run,
        await config(run),
        {
          ...event,
          email: record.email,
          code: record.code,
          full_name: record.data.full_name,
        },
        event.id,
      );
      await audit(run, "Gửi lại kết quả đã công bố", record.code);
      return { ok: true };
    }
    if (key === "results" && m === "POST") {
      need(
        typeof v.version === "string" && v.version.length === 64,
        "Vui lòng kiểm tra danh sách trước khi công bố",
      );
      const summary = await release(run, id, v.version);
      await audit(
        run,
        "Công bố kết quả",
        id + " · " + summary.pending + " đơn · " + summary.emails + " email",
      );
      return summary;
    }
    if (key === "outbox" && m === "POST" && sub === "retry") {
      const [row] = await run("SELECT * FROM outbox WHERE id=$1 FOR UPDATE", [
        id,
      ]);
      need(row && !row.cancelled_at, "Thư không còn hiệu lực", 409);
      if (!row.sent_at) {
        need(row.retry_at, "Thư đang chờ gửi", 409);
        await run(
          "UPDATE outbox SET retry_at=NULL,last_error=NULL WHERE id=$1",
          [id],
        );
      } else {
        need(row.event_id, "Chỉ gửi lại thư kết quả còn hiệu lực");
        const [event] = await run(
          `SELECT e.id,e.status,e.note,s.title,a.code,a.email,a.data->>'full_name' AS full_name
 FROM student_events e JOIN applications a ON a.id=e.application_id JOIN scholarships s ON s.id=a.scholarship_id
 WHERE e.id=$1 AND NOT s.deleted AND NOT EXISTS(SELECT 1 FROM student_events newer WHERE newer.application_id=a.id AND newer.id>e.id)`,
          [row.event_id],
        );
        need(event, "Kết quả đã được cập nhật. Không thể gửi lại thư cũ.", 409);
        const [last] = await run(
          "SELECT id FROM outbox WHERE event_id=$1 ORDER BY id DESC LIMIT 1",
          [row.event_id],
        );
        need(last.id === row.id, "Đã có lượt gửi mới hơn", 409);
        await notifyEvent(run, await config(run), event, event.id);
      }
      await audit(run, "Gửi lại email", id);
      return { ok: true };
    }

    if (catalogKind) {
      v.kind = catalogKind;
      if (id) v.code = id;
      if (m === "DELETE") {
        need(id, "Thiếu mã danh mục");
        const hidden = await run(
          "UPDATE catalogs SET active=false WHERE kind=$1 AND code=$2 RETURNING code",
          [catalogKind, id],
        );
        need(hidden.length, "Không tìm thấy danh mục", 404);
        await audit(run, "Ẩn danh mục " + catalogKind, id);
        return { ok: true };
      }
    }
    if (key === "admins" && id) {
      const [account] = await run(
        "SELECT id,name,email,role,active FROM admins WHERE id=$1 FOR UPDATE",
        [id],
      );
      need(account, "Không tìm thấy tài khoản", 404);
      Object.assign(v, {
        ...account,
        ...v,
        email: account.email,
        active: m === "DELETE" ? false : (v.active ?? account.active),
      });
    }
    if (key === "scholarships") {
      if (m === "DELETE") {
        await run("UPDATE scholarships SET deleted=true WHERE id=$1", [id]);
        await audit(run, "Xóa mềm học bổng", id);
        return { ok: true };
      }
      const original = id ? await scholarship(run, id, false, true) : null;
      need(!original?.archived_demo, "Học bổng minh họa đã được lưu trữ");
      const clone = sub === "clone";
      const s: Row = clone
        ? {
            ...original,
            ...v,
            publication: "DRAFT",
            closed: false,
            announced_at: null,
          }
        : v;
      need(
        s.title?.trim() && s.category && /^\d{4}-\d{4}$/.test(s.year),
        "Cần tên, nhóm và năm học dạng 2026-2027",
      );
      need(
        s.title.trim().length <= 255 &&
          (s.sponsor || "").length <= 255 &&
          (s.amount_note || "").length <= 255,
        "Tên, nhà tài trợ và quyền lợi không quá 255 ký tự mỗi mục",
      );
      const [startYear, endYear] = s.year.split("-").map(Number);
      need(endYear === startYear + 1, "Năm học phải gồm hai năm liên tiếp");
      if (clone)
        need(
          original && startYear > Number(original.year.slice(0, 4)),
          "Chọn năm học mới trước khi nhân bản",
        );
      need(
        !s.expected_month ||
          (Number.isInteger(+s.expected_month) &&
            +s.expected_month >= 1 &&
            +s.expected_month <= 12),
        "Tháng dự kiến phải từ 1 đến 12",
      );
      need(
        !s.cycle || ["MOT_LAN", "HANG_NAM", "HOC_KY"].includes(s.cycle),
        "Chu kỳ không hợp lệ",
      );
      const cfg = s.form_config || {};
      const min = Number(cfg.gpa?.min || 0),
        max = Number(cfg.files?.max_files || 5);
      need(
        min >= 0 && min <= 4 && max >= 1 && max <= 5 && Number.isInteger(max),
        "Kiểm tra GPA tối thiểu và số tệp tối đa",
      );
      const questionIds = new Set([
        "data",
        "files",
        "captcha",
        "supplement",
        "__proto__",
        "constructor",
        "prototype",
      ]);
      need(Array.isArray(s.questions || []), "Danh sách câu hỏi không hợp lệ");
      for (const question of s.questions || []) {
        need(
          question?.label?.trim() &&
            typeof question.id === "string" &&
            question.id &&
            !questionIds.has(question.id) &&
            ["TEXT", "TEXTAREA", "FILE", "SELECT", "MULTI"].includes(
              question.type,
            ),
          "Câu hỏi bị trùng mã hoặc thiếu thông tin",
        );
        questionIds.add(question.id);
        if (["SELECT", "MULTI"].includes(question.type)) {
          need(Array.isArray(question.options), "Cần nhập các lựa chọn");
          question.options = [
            ...new Set(
              question.options
                .map((option: string) => option.trim())
                .filter(Boolean),
            ),
          ];
          need(question.options.length, "Cần ít nhất một lựa chọn");
        }
      }
      need(
        (s.questions || []).filter(
          (item: Row) => item.type === "FILE" && item.required,
        ).length +
          Number(!!(cfg.files?.show && cfg.files.required)) <=
          5,
        "Số mục tệp bắt buộc vượt quá giới hạn 5 tệp",
      );
      need(
        (
          await run(
            "SELECT 1 FROM catalogs WHERE kind='category' AND code=$1 AND (active OR code=$2)",
            [s.category, original?.category || ""],
          )
        ).length,
        "Nhóm học bổng không hợp lệ",
      );
      need(
        ["PUBLISHED", "DRAFT", "HIDDEN"].includes(s.publication),
        "Trạng thái hiển thị không hợp lệ",
      );
      need(
        (!clone && original?.source && !s.open_at && !s.deadline_at) ||
          (s.open_at &&
            s.deadline_at &&
            +new Date(s.deadline_at) > +new Date(s.open_at)),
        "Hạn nộp phải sau ngày mở",
      );
      need(
        !s.result_at || +new Date(s.result_at) >= +new Date(s.deadline_at),
        "Ngày công bố phải sau hạn nộp",
      );
      for (const k of ["quota", "amount_value", "max_applications"])
        need(
          s[k] == null ||
            s[k] === "" ||
            (Number.isSafeInteger(Number(s[k])) &&
              Number(s[k]) >= (k === "amount_value" ? 0 : 1)),
          "Giá trị số không hợp lệ",
        );
      const data: Row = {};
      if (original?.source && !clone) {
        for (const k of [
          "source",
          "guide",
          "evidence",
          "deadline_label",
          "fit_intake",
        ])
          data[k] = original[k];
        if (original.deadline_label)
          need(
            s.closed && !s.open_at && !s.deadline_at,
            "Đợt đã kết thúc. Hãy tạo học bổng mới cho đợt tiếp theo.",
          );
        const track = original.questions?.find((q: Row) => q.tracks);
        if (track) {
          const edited = s.questions?.find((q: Row) => q.id === track.id);
          need(
            edited &&
              edited.type === "SELECT" &&
              edited.required &&
              JSON.stringify(edited.options) ===
                JSON.stringify(track.options) &&
              JSON.stringify(s.majors) === JSON.stringify(original.majors),
            "Chương trình và ngành phải khớp chính sách LHU.",
          );
          edited.tracks = track.tracks;
        }
      }
      need(
        !s.cover ||
          (typeof s.cover === "string" &&
            (s.cover === original?.cover ||
              ["/lhu-graduation.jpg", "/lhu-admission.jpg"].includes(s.cover) ||
              (s.cover.length < 560000 &&
                /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(
                  s.cover,
                )))),
        "Ảnh không hợp lệ hoặc quá lớn",
      );
      for (const k of [
        "cover",
        "scope",
        "registration",
        "demo",
        "sponsor",
        "amount_value",
        "amount_note",
        "quota",
        "max_applications",
        "eligibility",
        "required_docs",
        "review_time",
        "cycle",
        "expected_month",
        "form_config",
        "questions",
        "majors",
        "cohorts",
        "announced_at",
      ])
        data[k] = s[k];
      data.description = sanitize(String(s.description || ""), {
        allowedTags: ["p", "b", "strong", "i", "em", "ul", "ol", "li", "br"],
        allowedAttributes: {},
      });
      // Publishing results can happen while an editor has an older form open.
      if (
        !clone &&
        original?.announced_at &&
        (
          await run(
            "SELECT 1 FROM applications WHERE scholarship_id=$1 AND public_status IN ('APPROVED','REJECTED') LIMIT 1",
            [id],
          )
        ).length
      )
        data.announced_at = original.announced_at;
      const cols = [
        s.title.trim(),
        s.category,
        s.year,
        s.publication,
        s.open_at || null,
        s.deadline_at || null,
        s.result_at || null,
        !!s.closed,
        data,
      ];
      let target = id;
      if (id && !clone)
        await run(
          "UPDATE scholarships SET updated_at=now(),title=$1,category=$2,year=$3,publication=$4,open_at=$5,deadline_at=$6,result_at=$7,closed=$8,data=$9,published_at=CASE WHEN $4='PUBLISHED' THEN COALESCE(published_at,now()) ELSE published_at END WHERE id=$10",
          [...cols, id],
        );
      else {
        const slug =
          s.title
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/đ/g, "d")
            .replace(/[^a-z0-9]+/g, "-")
            .slice(0, 110) +
          "-" +
          secret().slice(0, 6);
        target = (
          await run(
            "INSERT INTO scholarships(title,category,year,publication,open_at,deadline_at,result_at,closed,data,slug,cloned_from,published_at,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,CASE WHEN $4='PUBLISHED' THEN now() END,$12) RETURNING id",
            [...cols, slug, clone ? id : null, a.id],
          )
        )[0].id;
        if (clone)
          await run(
            "INSERT INTO files(scholarship_id,field,name,mime,bytes) SELECT $1,field,name,mime,bytes FROM files WHERE scholarship_id=$2 AND NOT(id=ANY($3::int[]))",
            [target, id, s.remove_attachments || []],
          );
      }
      if (id && !clone && s.remove_attachments?.length)
        await run(
          "DELETE FROM files WHERE scholarship_id=$1 AND id=ANY($2::int[])",
          [id, s.remove_attachments],
        );
      await audit(
        run,
        clone ? "Nhân bản học bổng" : "Lưu học bổng",
        String(target),
      );
      for (const file of bundle?.getAll("attachments") || []) {
        need(typeof file !== "string", "Tệp không hợp lệ");
        await upload(run, file, "attachment", Number(target), null);
      }
      if (s.publication === "PUBLISHED" && !original?.published_at)
        await announce(run, Number(target), 0);
      return { id: target };
    }
    if (key === "applications" && m === "PATCH") {
      need(Object.hasOwn(statuses, v.status), "Trạng thái không hợp lệ");
      const ids = id === "bulk-status" ? v.ids : [Number(id)];
      need(Array.isArray(ids) && ids.length, "Chưa chọn hồ sơ");
      const c = await config(run);
      for (const aid of [...new Set(ids)].sort()) {
        const [r] = await run(
          "SELECT * FROM applications WHERE id=$1 FOR UPDATE",
          [aid],
        );
        need(r, "Không tìm thấy đơn", 404);
        const version =
          id === "bulk-status" && v.versions ? v.versions[aid] : v.updated_at;
        if (version || (id === "bulk-status" && v.versions))
          need(
            +new Date(version) === +new Date(r.updated_at),
            "Đơn vừa được cập nhật. Tải lại hồ sơ trước khi duyệt.",
            409,
          );
        const final = ["APPROVED", "REJECTED"].includes(v.status);
        const note = String(
          v.note_to_student ?? (v.status === r.status ? r.note_to_student : ""),
        ).trim();
        need(note.length <= 4000, "Ghi chú quá dài");
        const pending =
          final && (v.status !== r.public_status || note !== r.public_note);
        const visible = final
          ? r.public_status === "NEED_MORE"
            ? "REVIEWING"
            : r.public_status
          : v.status;
        const visibleNote = final
          ? r.public_status === "NEED_MORE"
            ? ""
            : r.public_note
          : note;
        await run(
          "UPDATE applications SET status=$1,note_to_student=$2,note_internal=$3,updated_at=now(),result_pending=$5,result_notify=$6,public_status=$7,public_note=$8 WHERE id=$4",
          [
            v.status,
            note,
            v.note_internal ?? r.note_internal,
            aid,
            pending,
            v.notify !== false,
            visible,
            visibleNote,
          ],
        );
        if (r.status !== v.status)
          await run(
            "INSERT INTO status_logs(application_id,admin_id,previous,current,note) VALUES($1,$2,$3,$4,$5)",
            [aid, a.id, r.status, v.status, note],
          );
        if (visible !== r.public_status || visibleNote !== r.public_note) {
          const [s] = await run("SELECT title FROM scholarships WHERE id=$1", [
            r.scholarship_id,
          ]);
          await expose(
            run,
            c,
            {
              ...r,
              title: s.title,
              full_name: r.data.full_name,
              status: visible,
              note: visibleNote,
            },
            c.notify && v.notify !== false && visible === "NEED_MORE",
          );
        }
        await audit(run, "Cập nhật đơn", String(aid));
      }
      return { ok: true };
    }
    if (key === "catalogs") {
      need(
        ["category", "major", "class", "cohort"].includes(v.kind) &&
          v.code?.trim() &&
          v.name?.trim(),
        "Thiếu thông tin danh mục",
      );
      v.code = v.code.trim();
      v.name = v.name.trim();
      const [oldName] = await run(
        "SELECT name FROM catalogs WHERE kind=$1 AND code=$2 FOR UPDATE",
        [v.kind, v.code],
      );
      need(
        !v.createOnly || !oldName,
        "Mã đã tồn tại. Hãy chọn Chỉnh sửa trong danh sách.",
        409,
      );
      if (
        oldName &&
        oldName.name !== v.name &&
        ["major", "cohort"].includes(v.kind)
      ) {
        // Keep program restrictions in sync with the renamed catalog entry.
        if (v.kind === "major") {
          const rows = await run(
            "SELECT id,data->'questions' AS questions FROM scholarships WHERE (data->'majors') ? $1 AND data ? 'questions' FOR UPDATE",
            [oldName.name],
          );
          for (const row of rows) {
            if (!Array.isArray(row.questions)) continue;
            let changed = false;
            for (const question of row.questions) {
              if (!question.tracks) continue;
              for (const [track, list] of Object.entries(question.tracks)) {
                if (!Array.isArray(list) || !list.includes(oldName.name))
                  continue;
                question.tracks[track] = list.map((name) =>
                  name === oldName.name ? v.name : name,
                );
                changed = true;
              }
            }
            if (changed)
              await run(
                "UPDATE scholarships SET data=jsonb_set(data,'{questions}',$1::jsonb),updated_at=now() WHERE id=$2",
                [JSON.stringify(row.questions), row.id],
              );
          }
        }
        const listKey = v.kind + "s";
        await run(
          `UPDATE scholarships SET data=jsonb_set(data,ARRAY[$1::text],
        (SELECT jsonb_agg(CASE WHEN val=$2 THEN $3 ELSE val END) FROM jsonb_array_elements_text(data->$1) AS items(val)))
        WHERE (data->$1) ? $2`,
          [listKey, oldName.name, v.name],
        );
      }
      const saved = await run(
        "INSERT INTO catalogs VALUES($1,$2,$3,$4) ON CONFLICT(kind,code) " +
          (v.createOnly
            ? "DO NOTHING"
            : "DO UPDATE SET name=excluded.name,active=excluded.active") +
          " RETURNING code",
        [v.kind, v.code, v.name, v.active !== false],
      );
      need(
        saved.length,
        "Mã đã tồn tại. Hãy chọn Chỉnh sửa trong danh sách.",
        409,
      );
    } else if (key === "admins") {
      v.email = String(v.email || "")
        .trim()
        .toLowerCase();
      v.name = String(v.name || "").trim();
      need(
        ["EDITOR", "ADMIN"].includes(v.role) && v.email && v.name,
        "Thiếu thông tin tài khoản",
      );
      need(
        v.email.trim().toLowerCase() !== a.email ||
          (v.role === "ADMIN" && v.active),
        "Không thể tự khóa hoặc hạ quyền",
      );
      const [old] = await run(
        "SELECT * FROM admins WHERE email=$1 FOR UPDATE",
        [v.email.toLowerCase()],
      );
      need(
        !v.createOnly || !old,
        "Email đã tồn tại. Hãy chọn Chỉnh sửa trong danh sách.",
        409,
      );
      need(old || v.password?.length >= 12, "Mật khẩu ít nhất 12 ký tự");
      if (v.password)
        need(v.password.length >= 12, "Mật khẩu ít nhất 12 ký tự");
      const saved = await run(
        "INSERT INTO admins(email,name,role,active,hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) " +
          (v.createOnly
            ? "DO NOTHING"
            : "DO UPDATE SET name=excluded.name,role=excluded.role,active=excluded.active,hash=excluded.hash") +
          " RETURNING id",
        [
          v.email.toLowerCase(),
          v.name,
          v.role,
          v.active !== false,
          v.password ? await bcrypt.hash(v.password, 12) : old.hash,
        ],
      );
      need(
        saved.length,
        "Email đã tồn tại. Hãy chọn Chỉnh sửa trong danh sách.",
        409,
      );
      if (old && (v.password || v.role !== old.role || v.active === false))
        await run("DELETE FROM sessions WHERE admin_id=$1", [old.id]);
    } else if (key === "settings") {
      need(
        !v.captcha ||
          (process.env.TURNSTILE_SECRET && process.env.TURNSTILE_SITE_KEY),
        "Thiếu khóa Turnstile trong môi trường",
      );
      const c = await config(run);
      for (const [field, tags] of Object.entries({
        confirmation: ["{code}", "{title}"],
        status_template: ["{status}", "{note}"],
      })) {
        if (field in v)
          need(
            typeof v[field] === "string" &&
              tags.every((tag) => v[field].includes(tag)),
            "Mẫu email phải giữ các trường " + tags.join(", "),
          );
      }
      if (v.milestones !== undefined) {
        const days = String(v.milestones).split(",").map(Number);
        need(
          days.every((n) => Number.isInteger(n) && n > 0 && n <= 366),
          "Mốc nhắc phải là số ngày từ 1 đến 366, cách nhau bằng dấu phẩy",
        );
        c.milestones = [...new Set(days)].sort((a, b) => b - a).join(", ");
      }
      need(
        !v.smtp_from || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.smtp_from),
        "Địa chỉ gửi email không hợp lệ",
      );
      for (const k of [
        "smtp_from",
        "faculty",
        "logo",
        "notify",
        "daily_summary",
        "captcha",
        "confirmation",
        "status_template",
      ])
        if (k in v) c[k] = v[k];
      await run("UPDATE settings SET data=$1 WHERE id=1", [c]);
    } else {
      need(false, "Không tìm thấy chức năng", 404);
    }
    await audit(run, "Cập nhật " + key, v.code || v.email || key);
    if (key === "admins" && v.email === a.email && v.password)
      return { ok: true, loginRequired: true };
    return { ok: true };
  });
}
