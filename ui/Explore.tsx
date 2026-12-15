"use client";
import { useFeedback } from "./common";
import RecordDialog from "./RecordDialog";
import { useState, useEffect } from "react";
import Link from "next/link";
import { date, Row, time } from "@/lib/shared";
import { api, Input, names, Notice, useData, Wait } from "./common";
export const links = [
  ["lich-hoc-bong", "Lịch học bổng"],
  ["goi-y", "Gợi ý cho bạn"],
  ["nhan-tin", "Nhận thông báo"],
  ["ho-so-mau", "Hồ sơ mẫu"],
  ["giang-vien", "Cơ hội giảng viên"],
];
export function Explore({ page, meta }: { page: string; meta: Row }) {
  return (
    <main className="wrap explore">
      <div className="explorelinks">
        {links.map(([key, title]) => (
          <Link
            key={key}
            className={page === key ? "current" : ""}
            aria-current={page === key ? "page" : undefined}
            href={"/" + key}
          >
            {title}
          </Link>
        ))}
      </div>
      {page === "lich-hoc-bong" ? (
        <Calendar />
      ) : page === "nhan-tin" || page === "goi-y" ? (
        <Preferences key={page} meta={meta} subscribe={page === "nhan-tin"} />
      ) : (
        <Resources key={page} meta={meta} sample={page === "ho-so-mau"} />
      )}
    </main>
  );
}
function Calendar() {
  const [year, Y] = useState(
      Number(
        new Intl.DateTimeFormat("en", {
          year: "numeric",
          timeZone: "Asia/Ho_Chi_Minh",
        }).format(new Date()),
      ),
    ),
    [forecast, F] = useState(false),
    [onlyActive, filterMonths] = useState(false);
  const { data, error } = useData("calendar?year=" + year);
  return (
    <>
      <div className="sectionhead">
        <h1>Lịch học bổng</h1>
        <div className="actions">
          <button
            className={forecast ? "secondary" : ""}
            aria-pressed={!forecast}
            onClick={() => F(false)}
          >
            Đã công bố
          </button>
          <button
            className={forecast ? "" : "secondary"}
            aria-pressed={forecast}
            onClick={() => F(true)}
          >
            Dự kiến 12 tháng tới
          </button>
        </div>
      </div>
      {!forecast ? (
        <div className="actions">
          <button
            aria-label="Năm trước"
            disabled={year <= 1900}
            className="secondary"
            onClick={() => Y(year - 1)}
          >
            ←
          </button>
          <b>{year}</b>
          <button
            className="secondary"
            aria-label="Năm sau"
            disabled={year >= 2200}
            onClick={() => Y(year + 1)}
          >
            →
          </button>
          <label className="check month-filter">
            <input
              type="checkbox"
              checked={onlyActive}
              onChange={(e) => filterMonths(e.target.checked)}
            />
            Chỉ hiện tháng có học bổng
          </label>
        </div>
      ) : (
        <p>
          Dự báo từ tháng dự kiến mở và lịch sử các đợt trước. Lịch chính thức
          sẽ được Khoa công bố riêng.
        </p>
      )}
      {!data ? (
        <Wait error={error} />
      ) : forecast ? (
        <div className="panel">
          {!data.forecast.length && (
            <p>Chưa có chu kỳ đủ thông tin để dự báo.</p>
          )}
          {data.forecast.map((r: Row, i: number) => (
            <div key={i} className="listrow">
              <b>
                Tháng {r.month}/{r.year}
              </b>
              <span>{r.title}</span>
              <small>Dự kiến - {r.history} đợt đã công bố</small>
            </div>
          ))}
        </div>
      ) : (
        <div className="months">
          {onlyActive && !data.events.length && (
            <p className="notice">Năm {year} chưa có lịch nhận hồ sơ.</p>
          )}
          {Array.from({ length: 12 }, (_, i) => {
            const month = year + "-" + String(i + 1).padStart(2, "0");
            const events = data.events.filter(
              (r: Row) =>
                r.open.slice(0, 7) <= month && r.deadline.slice(0, 7) >= month,
            );
            if (onlyActive && !events.length) return null;
            return (
              <section key={i} className="panel">
                <h3>Tháng {i + 1}</h3>
                {!events.length && <small>Chưa có lịch nhận hồ sơ</small>}
                {events.map((r: Row) => (
                  <Link key={r.slug} href={"/hoc-bong/" + r.slug}>
                    <b>{r.title}</b>
                    <small>
                      {r.open.slice(0, 7) < month && "Từ tháng trước - "}
                      {date(r.open)} – {date(r.deadline)} - {r.phase}
                    </small>
                  </Link>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
function Preferences({ meta, subscribe }: { meta: Row; subscribe: boolean }) {
  const [v, V] = useState<Row>({ categories: [], explain: true }),
    [busy, B] = useState(false),
    [msg, M, tone] = useFeedback(),
    [rows, R] = useState<Row[] | null>(null),
    [action, A] = useState<Row | null>(null);
  useEffect(() => {
    if (!subscribe) return;
    function readAction() {
      const params = new URLSearchParams(location.hash.slice(1));
      M("");
      if (params.has("huy")) A({ unsubscribe: params.get("huy") });
      else if (params.has("xac-nhan")) A({ confirm: params.get("xac-nhan") });
      else A(null);
    }
    readAction();
    window.addEventListener("hashchange", readAction);
    return () => window.removeEventListener("hashchange", readAction);
  }, [subscribe]);
  async function send() {
    B(true);
    M("");
    R(null);
    try {
      if (subscribe) {
        const r = await api(
          "subscribe",
          "POST",
          action || {
            email: v.email,
            category_codes: v.categories,
            consent: v.consent,
          },
        );
        M(r.message);
        if (action) {
          A({ done: true });
          history.replaceState(history.state, "", "/nhan-tin");
        }
      } else {
        const matches = await api("recommendations", "POST", v);
        R(matches);
        if (
          meta.ai &&
          v.explain &&
          matches.length &&
          !matches.some((r: Row) => r.explanation)
        )
          M(
            "Gemini chưa phản hồi. Bạn vẫn có thể xem lý do đối chiếu theo điều kiện của từng học bổng.",
          );
      }
    } catch (e: any) {
      M(e.message,"error");
    } finally {
      B(false);
    }
  }
  return (
    <div className="preferences">
      <div>
        <h1>{subscribe ? "Nhận thông báo học bổng" : "Gợi ý cho bạn"}</h1>
        <p>
          {subscribe
            ? "Chọn nhóm quan tâm để nhận tin khi có học bổng mới và trước hạn nộp."
            : "Xếp hạng các đợt còn nhận đơn theo ngành, khóa, GPA và nhóm bạn quan tâm. Hãy kiểm tra thêm các điều kiện trong thông báo gốc."}
        </p>
        {action ? (
          action.done ? (
            <button
              className="secondary"
              onClick={() => {
                A(null);
                M("");
              }}
            >
              Chọn lại nhóm nhận tin
            </button>
          ) : (
            <button disabled={busy} onClick={send}>
              {action.unsubscribe ? "Hủy nhận tin" : "Xác nhận đăng ký"}
            </button>
          )
        ) : (
          <form
            inert={busy}
            aria-busy={busy}
            onChange={() => {
              R(null);
              M("");
            }}
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            {subscribe ? (
              <Input
                k="email"
                label="Email nhận tin"
                type="email"
                required
                v={v}
                set={V}
              />
            ) : (
              <>
                {["major", "cohort"].map((k) => (
                  <Input
                    key={k}
                    k={k}
                    v={v}
                    set={V}
                    options={names(meta, k).map((c: Row) => c.name)}
                    required
                    label={k === "major" ? "Ngành" : "Khóa"}
                  />
                ))}
                <Input
                  k="gpa"
                  label="GPA tích lũy"
                  type="number"
                  min="0"
                  max="4"
                  step="0.01"
                  required
                  v={v}
                  set={V}
                />
              </>
            )}
            <fieldset>
              <legend>Nhóm quan tâm</legend>
              {names(meta, "category").map((c: Row) => (
                <label key={c.code} className="check">
                  <input
                    type="checkbox"
                    checked={v.categories.includes(c.code)}
                    onChange={(e) =>
                      V({
                        ...v,
                        categories: e.target.checked
                          ? [...v.categories, c.code]
                          : v.categories.filter((x: string) => x !== c.code),
                      })
                    }
                  />
                  {c.name}
                </label>
              ))}
            </fieldset>
            {subscribe && (
              <label className="check">
                <input
                  type="checkbox"
                  id="subscribe-consent"
                  required
                  checked={!!v.consent}
                  onChange={(e) => V({ ...v, consent: e.target.checked })}
                />
                Tôi đồng ý để Khoa lưu email và nhóm quan tâm để gửi thông báo
                học bổng. Tôi có thể hủy bằng liên kết trong thư.
              </label>
            )}
            {!subscribe && meta.ai && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={v.explain}
                  onChange={(e) => V({ ...v, explain: e.target.checked })}
                />
                Dùng Gemini diễn giải lý do cho tối đa 10 kết quả đầu
              </label>
            )}
            <button disabled={busy}>
              {busy
                ? "Đang xử lý…"
                : subscribe
                  ? "Đăng ký nhận tin"
                  : "Tìm học bổng phù hợp"}
            </button>
            {subscribe && meta.localMail && (
              <p>
                <small>
                  Ở bản dùng thử, thư xác nhận nằm trong thư mục .data/mail của
                  dự án.
                </small>
              </p>
            )}
          </form>
        )}
        <Notice tone={tone} text={msg} />
      </div>
      {rows && (
        <section>
          <h2>{rows.length} cơ hội phù hợp</h2>
          {!rows.length && (
            <p className="notice">
              Hiện chưa có học bổng đang mở phù hợp với hồ sơ của bạn.{" "}
              <Link href="/lich-hoc-bong">Xem lịch các đợt tiếp theo →</Link>
            </p>
          )}
          {rows.map((r) => (
            <div className="panel" key={r.slug}>
              <small>
                {r.deadline_at
                  ? "Hạn nộp " + time(r.deadline_at) + " (giờ Việt Nam)"
                  : "Chưa công bố hạn nộp"}
              </small>
              <h3>{r.title}</h3>
              <p>{r.reasons.join(" - ")}</p>
              {r.explanation && <p>Gemini - {r.explanation}</p>}
              <Link href={"/hoc-bong/" + r.slug}>Xem điều kiện →</Link>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
export const types: Record<string, string> = {
  SAMPLE: "Hồ sơ đạt học bổng",
  RESEARCH: "Đề tài nghiên cứu",
  GRANT: "Tài trợ giảng viên",
};
function Resources({ meta, sample }: { meta: Row; sample: boolean }) {
  const { data, error } = useData("resources"),
    [q, Q] = useState(""),
    [filter, F] = useState("");
  const rows = (data || []).filter(
    (r: Row) =>
      (r.kind === "SAMPLE") === sample &&
      (!filter || filter === (sample ? r.category : r.kind)) &&
      (r.title + " " + r.description + " " + r.sponsor)
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <h1>{sample ? "Thư viện hồ sơ mẫu" : "Cơ hội dành cho giảng viên"}</h1>
      <p>
        {sample
          ? "Tham khảo các hồ sơ từng đạt học bổng đã được Khoa duyệt công bố."
          : "Tìm đề tài, chương trình tài trợ và nộp hồ sơ theo hướng dẫn của đơn vị tổ chức."}
      </p>
      <div className="filters">
        <input
          aria-label="Tìm kiếm"
          value={q}
          onChange={(e) => Q(e.target.value)}
          placeholder="Tìm kiếm…"
        />
        <select
          aria-label="Phân loại"
          value={filter}
          onChange={(e) => F(e.target.value)}
        >
          <option value="">Tất cả nhóm</option>
          {(sample
            ? names(meta, "category")
            : ["RESEARCH", "GRANT"].map((code) => ({ code, name: types[code] }))
          ).map((c: Row) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {!data ? (
        <Wait error={error} />
      ) : !rows.length ? (
        <p className="notice">
          Chưa có {sample ? "hồ sơ mẫu" : "cơ hội"} phù hợp được công bố.
        </p>
      ) : (
        <div className="cards">
          {rows.map((r: Row) => {
            const closed =
              r.deadline &&
              Date.now() > Date.parse(r.deadline + "T23:59:59.999+07:00");
            return (
              <article className="panel" key={r.id}>
                <small>
                  {sample
                    ? (names(meta, "category").find(
                        (c: Row) => c.code === r.category,
                      )?.name || r.category) +
                      " - " +
                      r.year
                    : types[r.kind]}
                </small>
                <h2>{r.title}</h2>
                <b>{r.sponsor}</b>
                <p style={{ whiteSpace: "pre-line" }}>{r.description}</p>
                {r.deadline && (
                  <p>
                    {closed ? "Đã đóng" : "Hạn nộp"} - {date(r.deadline)}
                  </p>
                )}
                <div className="actions">
                  {r.filename && (
                    <a
                      className="btn secondary"
                      href={"/api/resources/" + r.id}
                    >
                      Tải PDF ↓
                    </a>
                  )}
                  {r.link && (
                    <a
                      className="btn"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={r.link}
                    >
                      {closed || sample ? "Nguồn thông tin" : "Xem và đăng ký"}{" "}
                      ↗
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
export function ResourceEditor({ meta }: { meta: Row }) {
  const { data, error, reload } = useData("admin/resources"),
    [open, show] = useState(false),
    [v, V] = useState<Row>({ kind: "SAMPLE" }),
    [msg, M, tone] = useFeedback(),
    [busy, B] = useState(false);
  const input = (k: string, label: string, props: Row = {}) => (
    <Input k={k} label={label} v={v} set={V} {...props} />
  );
  const sample = v.kind === "SAMPLE";
  return (
    <>
      <div className="fit-heading fit-title">
        <h1>Hồ sơ mẫu và cơ hội giảng viên</h1>
        <button
          onClick={() => {
            M("");
            show(true);
          }}
        >
          Thêm nội dung
        </button>
      </div>
      <div className="record-list">
        {open ? (
          <RecordDialog
            title={v.id ? "Chỉnh sửa nội dung" : "Thêm nội dung"}
            busy={busy}
            close={() => {
              show(false);
              V({ kind: v.kind });
              M("");
            }}
          >
            <form
              key={v.id || v.kind}
              className="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                f.set("data", JSON.stringify(v));
                B(true);
                try {
                  await api("admin/resources", "POST", f);
                  show(false);
                  M("Đã lưu nội dung.");
                  V({ kind: v.kind });
                  e.target instanceof HTMLFormElement && e.target.reset();
                  reload();
                } catch (e: any) {
                  M(e.message,"error");
                } finally {
                  B(false);
                }
              }}
            >
              <label className="field">
                Loại nội dung
                <select
                  disabled={!!v.id}
                  value={v.kind}
                  onChange={(e) => V({ kind: e.target.value })}
                >
                  {Object.entries(types).map(([k, l]) => (
                    <option value={k} key={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              {input("title", "Tên học bổng hoặc cơ hội", { required: true })}
              {input("description", "Nội dung và hướng dẫn", {
                type: "textarea",
                required: true,
              })}
              {sample ? (
                <>
                  {input("category", "Nhóm học bổng", {
                    options: names(meta, "category").map((c: Row) => ({
                      value: c.code,
                      label: c.name,
                    })),
                    required: true,
                  })}
                  {input("year", "Năm đạt", {
                    required: true,
                    type: "number",
                    min: 1900,
                    max: 2200,
                  })}
                  <label className="check">
                    <input
                      type="checkbox"
                      required
                      checked={!!v.cleared}
                      onChange={(e) => V({ ...v, cleared: e.target.checked })}
                    />
                    Tôi đã kiểm tra hồ sơ đạt học bổng, ẩn danh và có quyền công
                    bố tệp này.
                  </label>
                </>
              ) : (
                <>
                  {input("sponsor", "Đơn vị tổ chức", { required: true })}
                  {input("deadline", "Hạn nộp", {
                    type: "date",
                    required: true,
                  })}
                </>
              )}
              {input("link", sample ? "Nguồn tham khảo" : "Liên kết đăng ký", {
                required: !sample,
                type: "url",
              })}
              <label className="field">
                Tệp PDF tối đa 5 MB
                <input
                  name="file"
                  type="file"
                  accept=".pdf"
                  required={sample && !v.filename}
                />
              </label>
              {v.filename && (
                <>
                  <a href={"/api/admin/resources/" + v.id}>{v.filename}</a>
                  {!sample && (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!!v.remove}
                        onChange={(e) => V({ ...v, remove: e.target.checked })}
                      />
                      Gỡ PDF khi lưu
                    </label>
                  )}
                </>
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!v.published}
                  onChange={(e) => V({ ...v, published: e.target.checked })}
                />
                Công khai
              </label>
              <div className="actions">
                <button disabled={busy}>Lưu nội dung</button>
              </div>
              <Notice tone={tone} text={msg} />
            </form>
          </RecordDialog>
        ) : (
          <Notice tone={tone} text={msg} />
        )}
        <section>
          <h2>Danh sách nội dung</h2>
          {data?.length === 0 && (
            <p className="record-empty">
              Chưa có nội dung. Chọn “Thêm nội dung” để đăng hồ sơ mẫu hoặc cơ
              hội dành cho giảng viên.
            </p>
          )}
          {!data ? (
            <Wait error={error} />
          ) : (
            data.map((r: Row) => (
              <div className="listrow" key={r.id}>
                <div>
                  <small>
                    {types[r.kind]} - {r.published ? "Công khai" : "Nháp"}
                  </small>
                  <h3>{r.title}</h3>
                </div>
                <button
                  className="secondary"
                  onClick={() => {
                    M("");
                    V(r);
                    show(true);
                  }}
                >
                  Chỉnh sửa
                </button>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}
export function NoticeReader({
  apply,
  ai,
}: {
  apply: (data: Row) => void;
  ai: boolean;
}) {
  const [text, T] = useState(""),
    [file, F] = useState<File>(),
    [busy, B] = useState(false),
    [message, M, tone] = useFeedback();
  return (
    <details className="panel">
      <summary>Điền từ thông báo gốc hoặc PDF</summary>
      <p>
        {ai
          ? "Thông báo sẽ được gửi đến Gemini để trích xuất."
          : "Đang dùng bộ đọc cục bộ. Nhập mỗi mục theo mẫu “Tên học bổng: …”, “Số suất: …”, “Hạn nộp: 20/12/2026 17:00”."}
      </p>
      <label className="field" htmlFor="notice-text">
        Thông báo gốc
      </label>
      <textarea
        id="notice-text"
        value={text}
        onChange={(e) => T(e.target.value)}
      />
      <input
        aria-label="PDF thông báo"
        type="file"
        accept=".pdf"
        onChange={(e) => F(e.target.files?.[0])}
      />
      {file && text.trim() && (
        <p role="alert">
          Vui lòng xóa văn bản hoặc bỏ tệp PDF để chỉ đọc một thông báo mỗi lần.
        </p>
      )}
      {file && (
        <button
          type="button"
          className="secondary"
          onClick={(e) => {
            const input = e.currentTarget
              .closest("details")
              ?.querySelector<HTMLInputElement>("input[type=file]");
            if (input) input.value = "";
            F(undefined);
          }}
        >
          Bỏ PDF
        </button>
      )}
      <button
        type="button"
        disabled={busy || !!(file && text.trim())}
        onClick={async () => {
          const form = new FormData();
          form.set("text", text);
          if (file) form.set("file", file);
          B(true);
          try {
            const r = await api("admin/extract", "POST", form);
            apply(r.data);
            M(
              (r.ai ? "Gemini" : "Bộ đọc cục bộ") +
                " đã điền " +
                Object.keys(r.data).length +
                " mục. Kiểm tra các trường, đặc biệt ngày giờ, trước khi đăng.",
            );
          } catch (e: any) {
            M(e.message,"error");
          } finally {
            B(false);
          }
        }}
      >
        {busy ? "Đang trích xuất…" : "Điền vào bản nháp"}
      </button>
      <Notice tone={tone} text={message} />
    </details>
  );
}
