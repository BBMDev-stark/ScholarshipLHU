"use client";
import type { ReviewSet } from "./Review";
import Link from "next/link";
import { ReactNode, useEffect, useRef, useState } from "react";
import { date, money, Row, statuses, time } from "@/lib/shared";
import { api, Icon, Notice, useData, Wait } from "./common";

export function clock(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
export function ResultStatus({ row }: { row: Row }) {
  return (
    <span className={"fit-status " + row.status}>
      {statuses[row.status]}
      {row.result_pending ? (
        <small>Chờ công bố</small>
      ) : ["APPROVED", "REJECTED"].includes(row.status) ? (
        <small>Đã công bố</small>
      ) : null}
    </span>
  );
}
const primary = [
  ["", "Tổng quan", "grid"],
  ["hoc-bong", "Học bổng", "cap"],
  ["ho-so", "Quản lý hồ sơ", "file"],
  ["tai-nguyen", "Hồ sơ mẫu & giảng viên", "book"],
];
const system = [
  ["danh-muc", "Danh mục", "layers"],
  ["tai-khoan", "Tài khoản", "users"],
  ["cau-hinh", "Cấu hình", "settings"],
];
export function AdminShell({
  path,
  meta,
  children,
}: {
  path: string[];
  meta: Row;
  children: ReactNode;
}) {
  const { data: counts, reload: recount } = useData("admin/application-count");
  useEffect(() => {
    const update = () => recount();
    window.addEventListener("fit-review", update);
    window.addEventListener("fit-count", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("fit-review", update);
      window.removeEventListener("fit-count", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1031px)");
    const close = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  const a = meta.actor,
    full = a.role === "ADMIN";
  const current = ["don", "xet-duyet"].includes(path[0])
    ? "ho-so"
    : path[0] === "login"
      ? ""
      : path[0] || "";
  const label = [...primary, ...system].find((x) => x[0] === current)?.[1];
  function items(rows: string[][]) {
    return rows.map(([key, title, icon]) => (
      <Link
        key={key}
        aria-current={current === key ? "page" : undefined}
        href={key ? "/admin/" + key : "/admin"}
        onClick={() => drawer.current?.close()}
      >
        <Icon name={icon} />
        {title}
        {key === "ho-so" && counts && (
          <b
            className="fit-new"
            title="Đơn mới chưa xử lý ở tất cả năm học"
            aria-label={counts.received + " đơn mới"}
          >
            {counts.received}
          </b>
        )}
      </Link>
    ));
  }
  const sidebar = (
    <div className="fit-side">
      <Link
        href="/admin"
        className="fit-brand"
        onClick={() => drawer.current?.close()}
      >
        <img src={meta.logo || "/lhu.png"} alt="Đại học Lạc Hồng" />
        <span>
          Học bổng FIT<small>Đại học Lạc Hồng</small>
        </span>
      </Link>
      <div
        className="fit-links"
        role="navigation"
        aria-label="Quản trị học bổng"
      >
        <small>Quản lý</small>
        {items(primary)}
        {full && (
          <>
            <small>Hệ thống</small>
            {items(system)}
          </>
        )}
      </div>
      <div className="fit-user">
        <div>
          <div className="fit-faculty-mark"><img src="/lhu.png" width="46" height="32" alt="Đại học Lạc Hồng" />FIT</div>
          <span>
            {a.name === "Quản trị Khoa" ? "Khoa CNTT" : a.name}
            <small>{full ? "Quản trị viên" : "Biên tập viên"}</small>
          </span>
        </div>
        <button
          onClick={async () => {
            await api("admin/auth/logout", "POST", {});
            location.assign("/admin/login");
          }}
        >
          <Icon name="logout" size={18} />
          Đăng xuất
        </button>
      </div>
    </div>
  );
  return (
    <div className="fit-admin">
      <aside>{sidebar}</aside>
      <dialog
        ref={drawer}
        aria-label="Menu quản trị"
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <button
          className="fit-close"
          aria-label="Đóng menu"
          onClick={() => drawer.current?.close()}
        >
          <Icon name="close" />
        </button>
        {sidebar}
      </dialog>
      <div className="fit-body">
        <header className="fit-top">
          <button
            aria-label="Mở menu quản trị"
            onClick={() => drawer.current?.showModal()}
          >
            <Icon name="menu" />
          </button>
          <Link href="/admin" className="fit-mobile-brand">
            <img src={meta.logo || "/lhu.png"} alt="Đại học Lạc Hồng" />
            <strong>Học bổng FIT</strong>
          </Link>
          <div>
            {meta.faculty || "Khoa Công nghệ thông tin"} <span> / </span>
            <b>{label}</b>
          </div>
          <a
            className="adminlink"
            href="/"
            target="_blank"
            rel="noopener"
            title="Mở trang sinh viên trong thẻ mới"
          >
            Trang sinh viên ↗
          </a>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}

const format = (n: number) => n.toLocaleString("vi-VN");
const palette = [
  "#003b71",
  "#efb630",
  "#287f83",
  "#7798bf",
  "#ab5046",
  "#674c75",
];
function Trend({ days }: { days: Row[] }) {
  const [range, setRange] = useState(30);
  const points = days.slice(-range);
  const peak = Math.max(...points.map((d) => d.count));
  const step = Math.max(1, Math.ceil(peak / 4));
  const total = points.reduce((n, d) => n + d.count, 0);
  return (
    <section className="fit-box fit-trend">
      <div className="fit-heading">
        <h2>Đơn đăng ký</h2>
        <div className="fit-toggle">
          {[7, 30].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              onClick={() => setRange(n)}
            >
              {n} ngày
            </button>
          ))}
        </div>
      </div>
      <p>
        <strong>{format(total)} đơn</strong> từ {date(points[0].day)} đến{" "}
        {date(points[range - 1].day)}
      </p>
      <div className="fit-plot">
        {[4, 3, 2, 1, 0].map((i) => (
          <div key={i} className="fit-line" style={{ bottom: i * 25 + "%" }}>
            <span>{format(i * step)}</span>
          </div>
        ))}
        {points.map((d, i) => (
          <div
            key={d.day}
            className="fit-column"
            tabIndex={total ? 0 : undefined}
            aria-label={date(d.day) + ": " + d.count + " đơn"}
          >
            <div style={{ height: (100 * d.count) / (4 * step) + "%" }} />
            {total > 0 && (
              <b
                style={{
                  left: i < range * 0.22 ? "0" : undefined,
                  right: i >= range * 0.78 ? "0" : undefined,
                }}
              >
                {date(d.day)} - {d.count} đơn
              </b>
            )}
            {(range === 7 || [0, 6, 12, 18, 24, 29].includes(i)) && (
              <small
                className={
                  (range === 7 ? i % 2 === 1 : i === 6 || i === 24)
                    ? "fit-extra-date"
                    : undefined
                }
              >
                {d.day.slice(8) + "/" + d.day.slice(5, 7)}
              </small>
            )}
          </div>
        ))}
        {!total && (
          <span className="fit-empty">Chưa có đơn trong {range} ngày qua</span>
        )}
      </div>
    </section>
  );
}
function Breakdown({ r }: { r: Row }) {
  const [mode, change] = useState("status");
  const rows: { label: string; n: number }[] =
    mode === "status"
      ? Object.entries(statuses).map(([key, label]) => ({
          label,
          n: r.byStatus[key] || 0,
        }))
      : r.categories.map((c: Row) => ({ label: c.name, n: c[mode] }));
  const total = rows.reduce((sum, c) => sum + c.n, 0);
  let offset = 0;
  const parts = rows.map(({ n }, i) => {
    const start = offset;
    offset += (100 * n) / (total || 1);
    return palette[i % palette.length] + " " + start + "% " + offset + "%";
  });
  return (
    <section className="fit-box">
      <div className="fit-heading">
        <h2>Phân bố</h2>
        <select
          aria-label="Phân bố theo"
          value={mode}
          onChange={(e) => change(e.target.value)}
        >
          <option value="scholarships">Học bổng đã đăng</option>
          <option value="applications">Đơn theo nhóm</option>
          <option value="status">Trạng thái đơn</option>
        </select>
      </div>
      <div className="fit-breakdown">
        <div
          className="fit-ring"
          style={{
            background: total
              ? "conic-gradient(" + parts.join(",") + ")"
              : "#e9eef6",
          }}
        >
          <div>
            <strong>{format(total)}</strong>
            <small>{mode === "scholarships" ? "Học bổng" : "Đơn"}</small>
          </div>
        </div>
        <div className="fit-key">
          {rows.map(({ label, n }, i) => (
            <div key={i}>
              <i style={{ background: palette[i % palette.length] }} />
              <span>{label}</span>
              <b>{format(n)}</b>
              <small>{total ? Math.round((n * 100) / total) + "%" : "—"}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Dashboard({
  full,
  open,
}: {
  full: boolean;
  open: (selection: ReviewSet) => void;
}) {
  const [year, Y] = useState("2026-2027");
  const [notice, setNotice] = useState("");
  const {
    data: r,
    error,
    reload,
  } = useData("admin/dashboard?academic_year=" + encodeURIComponent(year));
  useEffect(() => {
    const saved = () => {
      setNotice("Đã lưu hồ sơ.");
      reload();
    };
    window.addEventListener("fit-review", saved);
    return () => window.removeEventListener("fit-review", saved);
  }, []);
  const years = Array.from(
    new Set<string>([
      ...(r?.years || []),
      year,
      "2026-2027",
      ...[-1, 1].map((offset) => {
        const start = Number(year.slice(0, 4)) + offset;
        return start + "-" + (start + 1);
      }),
    ]),
  )
    .sort()
    .reverse();
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  return (
    <>
      <div className="fit-heading fit-title">
        <h1>Tổng quan</h1>
        <div className="actions">
          <label>
            Năm học{" "}
            <select
              aria-label="Năm học"
              value={year}
              onChange={(e) => {
                setNotice("");
                Y(e.target.value);
              }}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          {full && (
            <a
              className="btn"
              href={
                "/api/admin/report?academic_year=" + encodeURIComponent(year)
              }
            >
              Xuất báo cáo năm
            </a>
          )}
        </div>
      </div>
      {!r || r.year !== year ? (
        <Wait error={error} />
      ) : (
        <>
          <div
            className="fit-stats queue-stats"
            role="group"
            aria-label="Chỉ số năm học"
          >
            {[
              ["Học bổng đang mở", r.open, "hoc-bong?open=1&"],
              ["Tổng đơn đăng ký", r.total, "ho-so?"],
              [
                "Chờ xét duyệt",
                r.byStatus.RECEIVED + r.byStatus.REVIEWING,
                "xet-duyet?",
              ],
              ["Sinh viên đạt", r.awarded, "ho-so?status=APPROVED&"],
              ["Đơn mới trong 7 ngày", r.new7, "ho-so?recent=7&"],
            ].map(([label, value, path]) => (
              <Link
                className="fit-box"
                key={label}
                href={"/admin/" + path + "year=" + year}
              >
                <div>
                  {label}
                  <strong>{format(value)}</strong>
                </div>
              </Link>
            ))}
          </div>
          <div className="fit-grid queue-graphs">
            <Trend days={r.days} />
            <Breakdown r={r} />
          </div>
          <div className="fit-overview">
            <section className="fit-box fit-work">
              <div className="fit-heading">
                <h2>Trạng thái hồ sơ</h2>
                <Link href={"/admin/xet-duyet?year=" + year}>Xét duyệt →</Link>
              </div>
              <div className="fit-counts">
                {Object.entries({
                  RECEIVED: "Mới chưa xử lý",
                  REVIEWING: "Đang xét",
                  NEED_MORE: "Cần bổ sung",
                  APPROVED: "Đạt",
                  REJECTED: "Không đạt",
                }).map(([k, label]) => (
                  <Link
                    key={k}
                    href={
                      "/admin/" +
                      (["APPROVED", "REJECTED"].includes(k)
                        ? "ho-so"
                        : "xet-duyet") +
                      "?year=" +
                      year +
                      "&status=" +
                      k
                    }
                  >
                    <span className={"fit-status " + k}>{label}</span>
                    <b>{format(r.byStatus[k])} đơn</b>
                    <i aria-hidden="true" className={k}>
                      <span
                        style={{
                          width: (100 * r.byStatus[k]) / (r.total || 1) + "%",
                        }}
                      />
                    </i>
                    {(k === "APPROVED" || k === "REJECTED") && (
                      <small>
                        {format(k === "APPROVED" ? r.awarded : r.rejected)} sinh
                        viên
                      </small>
                    )}
                  </Link>
                ))}
              </div>
              {full && r.unpublished > 0 && (
                <p>
                  <Link
                    href={
                      "/admin/xet-duyet?year=" + year + "&status=unpublished"
                    }
                  >
                    {format(r.unpublished)} kết quả chờ công bố →
                  </Link>
                </p>
              )}
            </section>
            <section className="fit-box fit-work">
              <div className="fit-heading">
                <h2>Hồ sơ mới nhất</h2>
                <Link href={"/admin/ho-so?year=" + year}>Tất cả hồ sơ →</Link>
              </div>
              <Notice text={notice} />
              {!r.recent.length ? (
                <p>Chưa có hồ sơ trong năm học này.</p>
              ) : (
                <>
                  <div className="recent-labels" aria-hidden="true">
                    {[
                      "STT",
                      "Sinh viên",
                      "MSSV",
                      "Lớp",
                      "Học bổng",
                      "Ngày nộp",
                      "Trạng thái",
                      "Thao tác",
                    ].map((l) => (
                      <span key={l}>{l}</span>
                    ))}
                  </div>
                  {r.recent.slice(0, 5).map((item: Row, i: number) => (
                    <div className="fit-recent" key={item.id}>
                      <span>{i + 1}</span>
                      <b>{item.full_name}</b>
                      <span>{item.student_id}</span>
                      <span>{item.class_name || "—"}</span>
                      <span>{item.title}</span>
                      <div>
                        {date(item.created_at)}
                        <small>{clock(item.created_at)}</small>
                      </div>
                      <ResultStatus row={item} />
                      <button
                        className="secondary"
                        onClick={() => {
                          setNotice("");
                          open({
                            ids: r.recent.map((x: Row) => x.id),
                            index: i,
                            page: 1,
                            total: r.recent.length,
                            size: 5,
                          });
                        }}
                      >
                        {["RECEIVED", "REVIEWING"].includes(item.status)
                          ? "Xét duyệt"
                          : "Xem hồ sơ"}
                      </button>
                    </div>
                  ))}
                  <small>
                    Hiển thị {Math.min(5, r.recent.length)} trong{" "}
                    {format(r.total)} hồ sơ
                  </small>
                </>
              )}
            </section>
          </div>
          <div className="fit-grid">
            <section className="fit-box">
              <div className="fit-heading">
                <h2>Học bổng sắp hết hạn</h2>
                <Link href="/admin/hoc-bong">Xem tất cả →</Link>
              </div>
              <p>Các đợt kết thúc trong 14 ngày tới</p>
              {!r.closing.length && <p>Chưa có đợt sắp hết hạn.</p>}
              {[...r.closing]
                .sort(
                  (a, b) =>
                    Date.parse(a.deadline_at) - Date.parse(b.deadline_at),
                )
                .map((s) => {
                  const end = new Date(Date.parse(s.deadline_at) + 7 * 3600000)
                    .toISOString()
                    .slice(0, 10);
                  const days = (Date.parse(end) - Date.parse(today)) / 86400000;
                  return (
                    <Link
                      className="fit-due"
                      href={"/admin/hoc-bong/" + s.id}
                      key={s.id}
                    >
                      <time className="fit-date" dateTime={s.deadline_at}>
                        <b>{end.slice(8)}</b>Tháng {end.slice(5, 7)}
                      </time>
                      <div>
                        <b>{s.title}</b>
                        <small>
                          Hạn nộp lúc{" "}
                          {new Date(s.deadline_at).toLocaleTimeString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: "Asia/Ho_Chi_Minh",
                          })}{" "}
                          - {date(s.deadline_at)}
                        </small>
                      </div>
                      <span className={days <= 3 ? "urgent" : ""}>
                        {days ? "Còn " + days + " ngày" : "Hôm nay"}
                      </span>
                    </Link>
                  );
                })}
              <Link className="fit-create" href="/admin/hoc-bong/tao-moi">
                + Tạo học bổng
              </Link>
            </section>
            <section className="fit-box">
              <h2>Thống kê năm học</h2>
              {[
                ["Học bổng đã đăng", r.duration.length],
                ["Lượt xem", r.views],
                ["Sinh viên đăng ký", r.persons],
                ["Sinh viên đạt đã công bố", r.confirmed],
                ["Giá trị đã công bố", money(r.value)],
                ["Suất chưa quy đổi", r.unpriced],
                ["Đơn nộp trong 7 ngày cuối", r.late],
                ["Đơn nộp sớm", r.early],
                ["Đơn chưa phân loại hạn", r.undated],
                ["SV nộp nhóm khó khăn", r.hardship],
              ].map(([l, v]) => (
                <div className="fit-fact" key={l}>
                  <span>{l}</span>
                  <b>{typeof v === "number" ? format(v) : v}</b>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  );
}
