"use client";
import { useFeedback } from "./common";
import { useConfirm } from "./Confirmation";
import { useEffect, useState } from "react";
import { api, Notice, useData, Wait } from "./common";
import { time, Row } from "@/lib/shared";
export function PublishResults({
  id,
  refresh,
}: {
  id: string;
  refresh: () => void;
}) {
  const { data: r, error, reload } = useData("admin/results/" + id);
  const [msg, M, tone] = useFeedback(),
    [busy, B] = useState(false);
  if (!r) return <Wait error={error} />;
  const ask = useConfirm();
  async function publish() {
    if (
      busy ||
      !(await ask({
        title: "Công bố " + r.pending + " kết quả?",
        description:
          "Sinh viên sẽ tra cứu được kết quả ngay. Thao tác áp dụng cho toàn bộ học bổng, kể cả hồ sơ ngoài bộ lọc hiện tại.",
        facts: [
          ["Học bổng", r.title],
          ["Hồ sơ chưa có kết quả", r.unfinished],
          ["Email sẽ xếp hàng", r.emails],
        ],
        accept: "Công bố kết quả",
      }))
    )
      return;
    B(true);
    M("");
    try {
      const result = await api("admin/results/" + id, "POST", {
        version: r.version,
      });
      M(
        "Đã công bố " +
          result.pending +
          " kết quả. " +
          result.emails +
          " thư được xếp hàng. Xem tình trạng trong Cấu hình.",
      );
      refresh();
    } catch (e: any) {
      M(e.message, "error");
    } finally {
      B(false);
      reload();
    }
  }
  return (
    <section className="panel fit-publication">
      <div className="fit-heading">
        <h2>Công bố kết quả - {r.title}</h2>
        <button disabled={!r.pending || busy} onClick={publish}>
          {busy ? "Đang công bố…" : "Công bố kết quả"}
        </button>
      </div>
      <p>
        <b>{r.pending} kết quả chờ công bố</b> - {r.approved} đạt - {r.rejected}{" "}
        không đạt - {r.unfinished} hồ sơ chưa có quyết định
      </p>
      <p>
        Áp dụng cho cả học bổng, không giới hạn theo trang hoặc bộ lọc. Sinh
        viên tra cứu được ngay sau khi công bố.
      </p>
      <p>
        {r.notify
          ? r.emails + " thư theo lựa chọn khi xét duyệt. "
          : "Đang tắt thông báo kết quả. "}
        {r.mode === "demo"
          ? "Chế độ thử nghiệm chỉ lưu thư trên máy."
          : r.mode === "off"
            ? "Chưa có máy chủ SMTP. Thư sẽ chờ cấu hình."
            : "Đã cấu hình máy chủ SMTP."}
      </p>
      <Notice tone={tone} text={msg} />
    </section>
  );
}
export function MailLog() {
  const [page, P] = useState(0),
    [busy, B] = useState(false),
    [msg, M, tone] = useFeedback();
  const { data, error, reload } = useData("admin/outbox?page=" + page);
  const ask = useConfirm();
  async function retry(r: Row) {
    if (
      busy ||
      !(await ask({
        title: "Gửi lại email?",
        description: "Hệ thống sẽ xếp thư vào hàng đợi gửi lại.",
        facts: [
          ["Người nhận", r.recipient],
          ["Tiêu đề", r.subject],
        ],
        accept: "Gửi lại email",
      }))
    )
      return;
    B(true);
    M("");
    try {
      await api("admin/outbox/" + r.id + "/retry", "POST", {});
      M("Đã xếp lịch gửi lại. Nhấn Làm mới để xem tình trạng.");
    } catch (e: any) {
      M(e.message, "error");
    } finally {
      B(false);
      reload();
    }
  }
  useEffect(() => {
    if (!data?.some((r: Row) => !r.sent_at && !r.cancelled_at && !r.retry_at))
      return;
    const t = setTimeout(reload, 12000);
    return () => clearTimeout(t);
  }, [data]);
  return (
    <section className="panel fit-mail">
      <div className="fit-heading">
        <h2>Email giao dịch</h2>
        <button className="secondary" onClick={reload}>
          Làm mới
        </button>
      </div>
      <p>
        SMTP tiếp nhận nghĩa là máy chủ thư đã nhận yêu cầu gửi. Thư vẫn có thể
        bị lọc hoặc trả lại.
      </p>
      <Notice tone={tone} text={msg} />
      {!data ? (
        <Wait error={error} />
      ) : !data.length ? (
        <p>Không có thư.</p>
      ) : (
        data.map((r: Row) => (
          <div className="listrow" key={r.id}>
            <div>
              <b>{r.subject}</b>
              <br />
              {r.recipient}
              <br />
              <small>
                {time(r.created_at)} - {r.attempts} lần thử
              </small>
            </div>
            <div>
              <b>
                {r.cancelled_at
                  ? "Đã hủy do trạng thái mới"
                  : r.sent_at
                    ? (r.channel === "demo"
                        ? "Đã lưu thử trên máy"
                        : r.channel === "smtp"
                          ? "SMTP đã tiếp nhận"
                          : "Đã xử lý trước nâng cấp") +
                      " - " +
                      time(r.sent_at)
                    : r.retry_at
                      ? "Gửi lỗi " +
                        (r.last_error || "") +
                        " - Thử lại từ " +
                        time(r.retry_at)
                      : "Chờ gửi"}
              </b>
              {!r.cancelled_at &&
                (r.retry_at || (r.sent_at && r.current_event)) && (
                  <button
                    type="button"
                    disabled={busy}
                    className="secondary"
                    onClick={() => retry(r)}
                  >
                    Gửi lại
                  </button>
                )}
            </div>
          </div>
        ))
      )}
      <div className="actions">
        <button disabled={!page} onClick={() => P(page - 1)}>
          Trang trước
        </button>
        Trang {page + 1}
        <button disabled={data?.length !== 50} onClick={() => P(page + 1)}>
          Trang sau
        </button>
      </div>
    </section>
  );
}
