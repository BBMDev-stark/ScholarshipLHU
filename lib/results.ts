import { config, digest, Query } from "./db";
import { Row, statuses } from "./shared";
import { need, template } from "./service";

export function resultText(c: Row, r: Row) {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(
    /\/$/,
    "",
  );
  const note = r.note || "";
  const message = template(c.status_template, {
    code: r.code,
    title: r.title,
    status: statuses[r.status],
    note,
  });
  return [
    "Chào " + (r.full_name || "bạn") + ",",
    r.title,
    message,
    r.status === "NEED_MORE"
      ? "Vui lòng mở trang tra cứu và gửi minh chứng theo yêu cầu của Khoa."
      : "Bạn có thể xem lịch sử xử lý bằng MSSV và email đã đăng ký.",
    base + "/tra-cuu",
  ].join("\n\n");
}
export async function notifyEvent(q: Query, c: Row, r: Row, eventId: number) {
  await q(
    "INSERT INTO outbox(recipient,subject,body,event_id) VALUES($1,$2,$3,$4)",
    [
      r.email,
      "[LHU] " + statuses[r.status] + " · " + r.code,
      resultText(c, r),
      eventId,
    ],
  );
}
export async function expose(q: Query, c: Row, r: Row, mail: boolean) {
  await q(
    "UPDATE outbox SET cancelled_at=now(),body='' WHERE sent_at IS NULL AND cancelled_at IS NULL AND event_id IN (SELECT id FROM student_events WHERE application_id=$1)",
    [r.id],
  );
  const [event] = await q(
    "INSERT INTO student_events(application_id,status,note) VALUES($1,$2,$3) RETURNING id",
    [r.id, r.status, r.note],
  );
  if (mail) await notifyEvent(q, c, r, event.id);
}
export async function release(q: Query, id: string, version?: string) {
  need(/^\d+$/.test(id), "Chọn học bổng");
  const publish = version !== undefined;
  const [s] = await q(
    "SELECT id,title FROM scholarships WHERE id=$1 AND NOT deleted" +
      (publish ? " FOR UPDATE" : ""),
    [id],
  );
  need(s, "Không tìm thấy học bổng", 404);
  const rows = await q(
    "SELECT id,status,code,email,data->>'full_name' AS full_name,note_to_student AS note,result_pending,result_notify,updated_at FROM applications WHERE scholarship_id=$1 ORDER BY id" +
      (publish ? " FOR UPDATE" : ""),
    [id],
  );
  const pending = rows.filter((r) => r.result_pending);
  const c = await config(q);
  const hash = digest(
    JSON.stringify([
      s.title,
      c.notify,
      rows.map((r) => [
        r.id,
        r.status,
        r.result_pending,
        r.updated_at,
        r.result_notify,
        r.note,
      ]),
    ]),
  );
  const summary = {
    version: hash,
    title: s.title,
    total: rows.length,
    pending: pending.length,
    approved: pending.filter((r) => r.status === "APPROVED").length,
    rejected: pending.filter((r) => r.status === "REJECTED").length,
    unfinished: rows.filter((r) => !["APPROVED", "REJECTED"].includes(r.status))
      .length,
    emails: pending.filter((r) => c.notify && r.result_notify).length,
    notify: c.notify,
    mode: process.env.SMTP_HOST
      ? "smtp"
      : process.env.DATABASE_URL
        ? "off"
        : "demo",
  };
  if (!publish) return summary;
  need(
    version === hash && pending.length,
    "Danh sách đã thay đổi hoặc đã công bố. Hãy làm mới trước khi tiếp tục.",
    409,
  );
  for (const r of pending) {
    await expose(q, c, { ...r, title: s.title }, c.notify && r.result_notify);
  }
  await q(
    "UPDATE applications SET public_status=status,public_note=coalesce(note_to_student,''),result_pending=false,updated_at=now() WHERE scholarship_id=$1 AND result_pending",
    [id],
  );
  await q(
    "UPDATE scholarships SET data=jsonb_set(data,'{announced_at}',to_jsonb(now())) WHERE id=$1",
    [id],
  );
  return summary;
}
