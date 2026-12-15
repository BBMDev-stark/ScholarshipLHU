"use client";
import { useFeedback } from "./common";
import RecordDialog from "./RecordDialog";
import { MailLog } from "./Publication";
import { useEffect, useState } from "react";
import { Row, time } from "@/lib/shared";
import { api, Input, Notice, useData, Wait } from "./common";
export default function Controls({ tab }: { tab: string }) {
  const key =
    tab === "danh-muc"
      ? "catalogs"
      : tab === "tai-khoan"
        ? "admins"
        : "settings";
  const { data, error, reload } = useData("admin/" + key),
    [draft, V] = useState<Row | null>(null),
    [open, show] = useState(false),
    [editing, edit] = useState(false),
    [busy, saving] = useState(false),
    [msg, M, tone] = useFeedback();
  const v: Row =
    draft ??
    (key === "settings"
      ? data
      : key === "admins"
        ? { role: "EDITOR", active: true }
        : { kind: "class", active: true });
  const input = (k: string, label: string, props: Row = {}) => (
    <Input k={k} v={v} set={V} label={label} {...props} />
  );
  if (!data) return <Wait error={error} />;
  const noun = key === "admins" ? "tài khoản" : "danh mục";
  const form = (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        M("");
        saving(true);
        try {
          const result = await api(
            "admin/" + key,
            "POST",
            key === "settings" ? v : { ...v, createOnly: !editing },
          );
          if (result.loginRequired) {
            location.assign("/admin/login");
            return;
          }
          V(null);
          edit(false);
          show(false);
          M("Đã lưu thay đổi.");
          reload();
        } catch (e: any) {
          M(e.message,"error");
        } finally {
          saving(false);
        }
      }}
    >
      {key === "catalogs" ? (
        <>
          {input("kind", "Loại danh mục", {
            disabled: editing,
            required: true,
            options: [
              { value: "category", label: "Nhóm học bổng" },
              { value: "major", label: "Ngành" },
              { value: "class", label: "Lớp" },
              { value: "cohort", label: "Khóa" },
            ],
          })}
          {input("code", "Mã", { required: true, readOnly: editing })}
          {input("name", "Tên hiển thị", { required: true })}
        </>
      ) : key === "admins" ? (
        <>
          {input("email", "Email", {
            type: "email",
            required: true,
            readOnly: editing,
          })}
          {input("name", "Họ tên", { required: true })}
          {input("role", "Vai trò", {
            options: [
              { value: "ADMIN", label: "Quản trị viên" },
              { value: "EDITOR", label: "Biên tập viên" },
            ],
            required: true,
          })}
          {input("password", "Mật khẩu mới (ít nhất 12 ký tự)", {
            type: "password",
            minLength: 12,
            required: !editing,
            autoComplete: "new-password",
          })}
        </>
      ) : (
        <>
          {input("faculty", "Tên Khoa")}
          {input("logo", "URL logo của Khoa")}
          {input("confirmation", "Mẫu email xác nhận ({code}, {title})", {
            type: "textarea",
          })}
          {input(
            "status_template",
            "Mẫu email trạng thái ({code}, {status}, {note})",
            { type: "textarea" },
          )}
          <p>Máy chủ SMTP - {v.smtp_host || "Chưa cấu hình gửi thật"}</p>
          <small>
            Giữ các trường mã đơn và tên học bổng trong thư xác nhận, trạng thái
            và ghi chú trong thư kết quả.
          </small>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={async () => {
              saving(true);
              M("");
              try {
                M(
                  (await api("admin/settings/verify-mail", "POST", {})).message,
                );
              } catch (e: any) {
                M(e.message,"error");
              } finally {
                saving(false);
              }
            }}
          >
            Kiểm tra kết nối SMTP
          </button>
          {input("smtp_from", "Địa chỉ gửi email", { type: "email" })}
          {input(
            "milestones",
            "Mốc nhắc hạn (ngày trước hạn nộp, gửi lúc 08:00)",
            { placeholder: "60, 30, 7" },
          )}
          {[
            ["captcha", "Bật Cloudflare Turnstile"],
            ["notify", "Gửi email đổi trạng thái"],
            [
              "daily_summary",
              "Gửi Admin tổng hợp đơn hôm trước theo học bổng lúc 08:00",
            ],
          ].map(([k, l]) => (
            <label className="check" key={k}>
              <input
                type="checkbox"
                checked={!!v[k]}
                onChange={(e) => V({ ...v, [k]: e.target.checked })}
              />
              {l}
            </label>
          ))}
        </>
      )}
      {key !== "settings" && (
        <label className="check">
          <input
            type="checkbox"
            checked={v.active !== false}
            onChange={(e) => V({ ...v, active: e.target.checked })}
          />
          Đang hoạt động
        </label>
      )}
      <div className="actions">
        <button disabled={busy}>Lưu thay đổi</button>
      </div>
      <Notice tone={tone} text={msg} />
    </form>
  );
  return (
    <>
      <div className="fit-heading fit-title">
        <h1>
          {key === "catalogs"
            ? "Quản lý danh mục"
            : key === "admins"
              ? "Tài khoản quản trị"
              : "Cấu hình hệ thống"}
        </h1>
        {key !== "settings" && (
          <button
            disabled={busy}
            onClick={() => {
              M("");
              show(true);
            }}
          >
            Thêm {noun}
          </button>
        )}
      </div>
      {key === "settings" ? (
        form
      ) : open ? (
        <RecordDialog
          title={(editing ? "Chỉnh sửa " : "Thêm ") + noun}
          busy={busy}
          close={() => {
            show(false);
            edit(false);
            V(null);
            M("");
          }}
        >
          {form}
        </RecordDialog>
      ) : (
        <Notice tone={tone} text={msg} />
      )}
      {key === "catalogs" && (
        <label className="field">
          Nhập danh sách lớp từ Excel (tên lớp ở cột A)
          <input
            type="file"
            accept=".xlsx"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f || busy) return;
              e.target.value = "";
              saving(true);
              M("");
              const d = new FormData();
              d.set("file", f);
              try {
                const r = await api("admin/catalogs/import", "POST", d);
                M("Đã đọc " + r.count + " dòng.");
                reload();
              } catch (e: any) {
                M(e.message,"error");
              } finally {
                saving(false);
              }
            }}
          />
        </label>
      )}
      <div className="record-list">
        {Array.isArray(data) && data.length > 0 && (
          <div className="record-columns" aria-hidden="true">
            <span>{key === "admins" ? "Họ tên và email" : "Tên và mã"}</span>
            <span>{key === "admins" ? "Vai trò" : "Loại danh mục"}</span>
            <span>Trạng thái</span>
            <span>Thao tác</span>
          </div>
        )}
        {Array.isArray(data) &&
          data.map((r: Row) => (
            <div className="listrow" key={r.email || r.kind + r.code}>
              <div className="record-id">
                <b>{r.name}</b>
                <small>{r.email || r.code}</small>
              </div>
              <span>
                {r.role === "ADMIN"
                  ? "Quản trị viên"
                  : r.role === "EDITOR"
                    ? "Biên tập viên"
                    : (
                        {
                          category: "Nhóm học bổng",
                          class: "Lớp",
                          major: "Ngành",
                          cohort: "Khóa",
                        } as Row
                      )[r.kind] || r.kind}
              </span>
              <span className={r.active ? "record-active" : ""}>
                {r.active ? "Hoạt động" : "Đã khóa / ẩn"}
              </span>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  M("");
                  edit(true);
                  V({ ...r, password: "" });
                  show(true);
                }}
              >
                Chỉnh sửa
              </button>
            </div>
          ))}
      </div>
      {key === "settings" && <Logs />}
    </>
  );
}
function Logs() {
  const notices = useData("admin/reminders");
  const { data } = useData("admin/audit");
  return (
    <>
      <h2>Thông báo theo nhóm</h2>
      <p>{notices.data?.subscribers || 0} địa chỉ đã xác nhận nhận tin</p>
      {notices.data?.logs.map((r: Row) => (
        <div
          className="listrow"
          key={r.scholarship_id + "-" + r.milestone_days}
        >
          <span>
            {r.title} -{" "}
            {r.milestone_days ? r.milestone_days + " ngày" : "Tin mới"}
          </span>
          <b>
            {r.sent_count} thư {r.sent_at && " - " + time(r.sent_at)}
          </b>
        </div>
      ))}
      <MailLog />
      <h2>Nhật ký thao tác</h2>
      {data?.map((r: Row) => (
        <div className="listrow" key={r.id}>
          <span>
            {r.name} - {r.action} - {r.entity}
          </span>
          <small>{time(r.created_at)}</small>
        </div>
      ))}
    </>
  );
}
