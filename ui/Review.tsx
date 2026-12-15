"use client";
import { useFeedback } from "./common";
import { useConfirm } from "./Confirmation";
import { useState, useRef, useEffect } from "react";
import { Row, fields, statuses, time } from "@/lib/shared";
import { Input, api, Notice, useData, Wait } from "./common";
export function StatusForm({
  v,
  set,
  batch,
}: {
  batch?: boolean;
  v: Row;
  set: (v: Row) => void;
}) {
  return (
    <>
      <Input
        id={batch ? "batch-status" : "status"}
        k="status"
        label="Trạng thái"
        v={v}
        set={(next: Row) => set({ ...next, note_to_student: "" })}
        options={Object.entries(statuses).map(([value, label]) => ({
          value,
          label,
        }))}
      />
      <Input
        id={batch ? "batch-student" : "note_to_student"}
        k="note_to_student"
        label={
          v.status === "REJECTED"
            ? "Lý do không đạt gửi sinh viên"
            : v.status === "NEED_MORE"
              ? "Yêu cầu bổ sung gửi sinh viên"
              : "Ghi chú gửi sinh viên"
        }
        type="textarea"
        v={v}
        set={set}
      />
      {["APPROVED", "REJECTED"].includes(v.status) && (
        <p className="notice">
          Kết quả và ghi chú chỉ hiện với sinh viên khi Admin công bố theo học
          bổng.
        </p>
      )}
      {v.status === "NEED_MORE" && (
        <p>
          Yêu cầu bổ sung hiển thị ngay khi lưu. Hãy ghi rõ minh chứng còn
          thiếu.
        </p>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={v.notify}
          onChange={(e) => set({ ...v, notify: e.target.checked })}
        />
        Gửi email khi công bố kết quả hoặc khi yêu cầu bổ sung
      </label>
    </>
  );
}
function ProofPreview({ file }: { file: Row }) {
  const [show, setShow] = useState(false);
  const [preview, setPreview] = useState<{ url: string; pdf: boolean } | null>(
    null,
  );
  const [error, fail] = useState("");
  useEffect(() => {
    if (!show) return;
    const controller = new AbortController();
    let url = "";
    fail("");
    fetch(file.url, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const blob = await res.blob();
        if (controller.signal.aborted) return;
        if (!["application/pdf", "image/jpeg", "image/png"].includes(blob.type))
          throw Error();
        url = URL.createObjectURL(blob);
        setPreview({ url, pdf: blob.type === "application/pdf" });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          fail("Không xem được tệp. Chọn tên tệp để tải xuống.");
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [show, file.url]);
  return (
    <div className="proof-preview">
      <button
        type="button"
        className="secondary"
        aria-expanded={show}
        onClick={() => {
          setPreview(null);
          setShow(!show);
        }}
      >
        {show ? "Đóng bản xem" : "Xem minh chứng"}
      </button>
      {show &&
        (preview ? (
          preview.pdf ? (
            <iframe title={file.name} src={preview.url} />
          ) : (
            <img alt={file.name} src={preview.url} />
          )
        ) : (
          <Wait error={error} />
        ))}
    </div>
  );
}
export function One({
  id,
  done,
  admin,
  savedNext,
}: {
  savedNext?: () => void;
  id: string;
  admin: boolean;
  done?: () => void;
}) {
  const ask = useConfirm();
  const [saving, setSaving] = useState(false);
  const { data: r, error, reload } = useData("admin/applications/" + id),
    [draft, V] = useState<Row | null>(null),
    [msg, M, tone] = useFeedback();
  if (!r) return <Wait error={error} />;
  const v = draft ?? {
    status: r.status,
    note_internal: r.note_internal,
    note_to_student: r.note_to_student,
    updated_at: r.updated_at,
    notify: r.result_notify !== false,
  };
  return (
    <>
      <span className="eyebrow">
        {r.code} - {r.title}
      </span>
      <h1>{r.data.full_name}</h1>
      <p>
        {statuses[r.status]}
        {r.result_pending
          ? " - Chờ công bố - Sinh viên đang thấy " + statuses[r.public_status]
          : ""}{" "}
        - Nộp lúc {time(r.created_at)}
      </p>
      {r.eligibility && (
        <details className="review-criteria">
          <summary>Điều kiện xét học bổng</summary>
          <p>{r.eligibility}</p>
        </details>
      )}
      <div className="twocol">
        <div className="panel">
          <h2>Thông tin hồ sơ</h2>
          {Object.entries(fields)
            .filter(([k]) => k !== "files")
            .map(([k, l]) => (
              <div key={k} className="listrow">
                <span>{l}</span>
                <b>{r.data[k] === "" ? "—" : (r.data[k] ?? "—")}</b>
              </div>
            ))}
          {Object.entries(r.data.answers || {}).map(([k, v]) => (
            <p key={k}>
              <b>{r.data.labels?.[k] || k}</b> - {String(v)}
            </p>
          ))}
          <h3>Minh chứng ({r.files.length})</h3>
          {!r.files.length && <p>Không có tệp đính kèm.</p>}
          {r.files.map((f: Row) => (
            <div key={f.id}>
              <a href={f.url}>
                {r.data.labels?.[f.field] ||
                  (f.field === "supplement" ? "Bổ sung" : "Minh chứng")}{" "}
                - {f.name} ↓
              </a>
              <ProofPreview file={f} />
            </div>
          ))}
        </div>
        <div>
          <div
            className="panel"
            data-dirty={!!draft}
            inert={saving}
            aria-busy={saving}
          >
            <h2>Xét duyệt</h2>
            <StatusForm v={v} set={V} />
            <Input
              k="note_internal"
              v={v}
              set={V}
              label="Ghi chú nội bộ"
              type="textarea"
            />
            {[done, savedNext]
              .slice(0, savedNext ? 2 : 1)
              .map((finish, index) => (
                <button
                  key={index}
                  className={index ? "secondary save-next" : ""}
                  disabled={saving || !v.status}
                  onClick={async () => {
                    if (saving) return;
                    setSaving(true);
                    M("");
                    try {
                      await api(
                        "admin/applications/" + id + "/status",
                        "PATCH",
                        v,
                      );
                      window.dispatchEvent(new Event("fit-review"));
                      if (finish) {
                        finish();
                        return;
                      }
                      V(null);
                      reload();
                      M("Đã lưu hồ sơ.");
                    } catch (e: any) {
                      M(e.message, "error");
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  {saving
                    ? "Đang lưu…"
                    : index
                      ? "Lưu và xem tiếp"
                      : "Lưu kết quả"}
                </button>
              ))}
            {admin &&
              !r.result_pending &&
              ["APPROVED", "REJECTED", "NEED_MORE"].includes(
                r.public_status,
              ) && (
                <div className="actions">
                  <button
                    className="secondary"
                    disabled={saving || !!draft}
                    onClick={async () => {
                      if (
                        !(await ask({
                          title: "Gửi lại kết quả?",
                          description:
                            "Sinh viên sẽ nhận lại email thông báo kết quả đã công bố.",
                          facts: [
                            ["Người nhận", r.email],
                            ["Kết quả", statuses[r.public_status]],
                          ],
                          accept: "Gửi lại email",
                        }))
                      )
                        return;
                      setSaving(true);
                      try {
                        await api("admin/outbox/" + id + "/result", "POST", {
                          updated_at: r.updated_at,
                        });
                        M(
                          "Đã xếp hàng gửi lại. Xem trạng thái thực tế trong Cấu hình → Email giao dịch.",
                        );
                      } catch (e: any) {
                        M(e.message, "error");
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    Gửi lại kết quả đã công bố
                  </button>
                </div>
              )}
            <Notice tone={tone} text={msg} />
          </div>
          <h3>Lịch sử trạng thái</h3>
          {r.logs.map((l: Row) => (
            <p key={l.id}>
              {time(l.created_at)} - {l.name || "Sinh viên"} -{" "}
              {statuses[l.current]} {l.note && " - " + l.note}
            </p>
          ))}
        </div>
      </div>
    </>
  );
}

export type ReviewSet = {
  ids: number[];
  index: number;
  page: number;
  total: number;
  size: number;
  query?: string;
};
export function ReviewDialog({
  selection,
  close,
  admin,
}: {
  selection: ReviewSet;
  close: () => void;
  admin: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [group, setGroup] = useState(selection);
  const [loading, busy] = useState(
    !!selection.query && selection.total > selection.size,
  );
  const [error, message] = useState("");
  const { ids, index, page, total, size } = group;
  // Freeze only the ordered IDs. Saving a decision can remove an entry from the live filter.
  useEffect(() => {
    if (!selection.query || selection.total <= selection.size) return;
    let active = true;
    api("admin/applications?" + selection.query + "&sequence=1")
      .then((result) => {
        if (!active) return;
        const ordered: number[] = result.rows.map((r: Row) => r.id);
        const pos = ordered.indexOf(selection.ids[selection.index]);
        if (pos < 0) throw Error("Danh sách đã thay đổi. Hãy mở lại hồ sơ.");
        setGroup({
          ids: ordered,
          index: pos,
          page: 1,
          size: ordered.length,
          total: ordered.length,
        });
      })
      .catch((e: Error) => {
        if (active) message(e.message);
      })
      .finally(() => {
        if (active) busy(false);
      });
    return () => {
      active = false;
    };
  }, [selection]);
  const current = (page - 1) * size + index + 1;
  const before = index > 0,
    after = index + 1 < ids.length;
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [group]);
  const ask = useConfirm();
  async function canLeave() {
    return (
      !loading &&
      !ref.current?.querySelector("[aria-busy=true]") &&
      (!ref.current?.querySelector("[data-dirty=true]") ||
        ask({
          title: "Bỏ thay đổi chưa lưu?",
          description:
            "Trạng thái và ghi chú vừa chỉnh trong hồ sơ này sẽ không được lưu.",
          cancel: "Tiếp tục chỉnh sửa",
          accept: "Bỏ thay đổi",
          danger: true,
        }))
    );
  }
  async function move(step: number, saved = false) {
    if (!saved && !(await canLeave())) return;
    const next = index + step;
    if (ids[next] != null) setGroup({ ...group, index: next });
  }
  return (
    <dialog
      ref={ref}
      className="fit-review"
      aria-label="Xét duyệt hồ sơ"
      onCancel={async (e) => {
        e.preventDefault();
        if (await canLeave()) close();
      }}
    >
      <div className="drawer-tools">
        <button
          className="secondary"
          disabled={!before || loading}
          onClick={() => move(-1)}
        >
          Hồ sơ trước
        </button>
        <b aria-live="polite">
          {current} / {total}
        </b>
        <button
          className="secondary"
          disabled={!after || loading}
          onClick={() => move(1)}
        >
          Hồ sơ sau
        </button>
        <button
          className="secondary"
          disabled={loading}
          onClick={async () => {
            if (await canLeave()) close();
          }}
        >
          Đóng
        </button>
      </div>
      <Notice tone="error" text={error} />
      <div inert={loading}>
        {loading ? (
          <Wait error="" />
        ) : (
          <One
            key={ids[index]}
            admin={admin}
            id={String(ids[index])}
            done={close}
            savedNext={ids[index + 1] != null ? () => move(1, true) : undefined}
          />
        )}
      </div>
    </dialog>
  );
}
