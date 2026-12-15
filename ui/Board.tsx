"use client";
import Link from "next/link";
import { useState, useRef, useEffect, useLayoutEffect, ReactNode } from "react";
import { amount, phase, time, Row, groups } from "@/lib/shared";
import { api, useData, names, Icon, Wait } from "./common";
import { links } from "./Explore";
import { ScholarshipBody } from "./ScholarshipBody";

const positions = [
  [],
  [[50, 49]],
  [
    [32, 39],
    [67, 60],
  ],
  [
    [23, 34],
    [51, 67],
    [77, 33],
  ],
  [
    [29, 26],
    [63, 33],
    [40, 72],
    [76, 69],
  ],
  [
    [22, 24],
    [70, 23],
    [48, 50],
    [25, 75],
    [76, 75],
  ],
  [
    [20, 31],
    [47, 20],
    [77, 32],
    [22, 76],
    [51, 64],
    [80, 77],
  ],
  [
    [25, 23],
    [70, 21],
    [12, 58],
    [49, 48],
    [86, 55],
    [33, 81],
    [68, 80],
  ],
  [
    [25, 23],
    [49, 14],
    [74, 25],
    [12, 53],
    [47, 51],
    [87, 54],
    [30, 81],
    [66, 80],
  ],
  [
    [25, 21],
    [43, 14],
    [68, 23],
    [15, 49],
    [50, 51],
    [83, 48],
    [32, 77],
    [54, 86],
    [71, 77],
  ],
];
const colors = ["#f8b331", "#5bd1ff", "#5de3bb", "#ff7896"];
function picture(s: Row) {
  return s.cover || "/lhu-graduation.jpg";
}
function urgent(s: Row) {
  return (
    !!s.deadline_at && phase(s) === "Đang mở" &&
    Date.parse(s.deadline_at) - Date.now() <= 14 * 86400000
  );
}
const shortDate = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
function Modal({
  label,
  kind,
  close,
  children,
}: {
  label: string;
  kind: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={"bd-modal " + kind}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="bd-inner">
        <button className="bd-close" onClick={close} aria-label="Đóng">
          <Icon name="close" />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function Paper({
  item,
  saved,
  logo,
  toggle,
}: {
  item: Row;
  logo?: string;
  saved: boolean;
  toggle: () => void;
}) {
  const { data: s, error, reload } = useData("scholarships/" + item.slug);
  const counted = useRef(false);
  useEffect(() => {
    if (s && !counted.current) {
      counted.current = true;
      api("scholarships/" + s.id + "/views", "POST").catch(() => {});
    }
  }, [s]);
  if (!s)
    return (
      <>
        <Wait error={error} />
        {error && <button onClick={reload}>Thử lại</button>}
      </>
    );
  return (
    <>
      <div className="bd-letter">
        <img src={logo || "/lhu.png"} alt="Đại học Lạc Hồng" />
        Khoa Công nghệ Thông tin
      </div>
      <div className="bd-paper-scroll">
        <div className="bd-heading">
          <img src={picture(s)} alt="" />
          <div>
            <b className={urgent(s) ? "bd-red" : ""}>
              {s.full ? "Đã đủ hồ sơ" : urgent(s) ? "Sắp hết hạn" : phase(s)}
            </b>
            <h2>{s.title}</h2>Năm học {s.year}
            {s.demo ? " - Dữ liệu minh họa" : ""}
          </div>
        </div>
        <div className="bd-facts">
          <div>
            {s.source ? "Quyền lợi" : "Giá trị mỗi suất"}
            <strong>{amount(s)}</strong>
          </div>
          <div>
            Số lượng
            <strong>{s.quota ? s.quota + " suất" : "Chưa công bố"}</strong>
          </div>
          <div>
            Hạn nộp
            <strong className={urgent(s) ? "bd-red" : ""}>
              {s.deadline_label ||
                (s.deadline_at ? time(s.deadline_at) : "Chưa công bố")}
            </strong>
          </div>
        </div>
        {s.sponsor && <p>Đơn vị tài trợ: {s.sponsor}</p>}
        <ScholarshipBody s={s} compact />
        {!s.source && (
          <>
            <p>Mở đăng ký: {time(s.open_at)}</p>
            <p>
              Công bố kết quả:{" "}
              {s.announced_at
                ? time(s.announced_at)
                : s.result_at
                  ? "Dự kiến " + time(s.result_at)
                  : "Chưa công bố"}
            </p>
          </>
        )}
      </div>
      <div className="bd-foot">
        <button className="secondary" aria-pressed={saved} onClick={toggle}>
          {saved ? "Bỏ lưu" : "Lưu học bổng"}
        </button>
        <Link className="btn" href={"/hoc-bong/" + s.slug}>
          Chi tiết →
        </Link>
        {!s.full && phase(s) === "Đang mở" && (
          <Link className="btn" href={"/hoc-bong/" + s.slug + "/dang-ky"}>
            {s.fit_intake ? "Đăng ký tại FIT" : "Đăng ký học bổng →"}
          </Link>
        )}
      </div>
    </>
  );
}

function Threads({ points }: { points: number[][] }) {
  const n = points.length;
  const edges =
    n === 9 && points === positions[9]
      ? [
          [0, 4],
          [0, 6],
          [3, 1],
          [4, 2],
          [1, 4],
          [6, 4],
          [4, 8],
          [4, 7],
          [8, 5],
        ]
      : Array.from({ length: Math.max(n - 1, 0) }, (_, i) => {
          const end = i + 1;
          let start = 0;
          const dist = (a: number) =>
            Math.hypot(
              (points[a][0] - points[end][0]) * 1.8,
              points[a][1] - points[end][1],
            );
          for (let j = 1; j < end; j++) if (dist(j) < dist(start)) start = j;
          return [start, end];
        });
  return (
    <svg
      className="bd-wires"
      viewBox="0 0 1000 500"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {edges.map(([a, b], i) => {
        const [x, y] = points[a],
          [u, v] = points[b];
        return (
          <path
            key={i}
            stroke={colors[i % 4]}
            d={
              "M" +
              x * 10 +
              " " +
              y * 5 +
              " Q" +
              (x + u) * 5 +
              " " +
              Math.min(495, (y + v) * 2.5 + Math.abs(x - u) * 2.6 + 30) +
              " " +
              u * 10 +
              " " +
              v * 5
            }
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

// Stable positions keep the dust from jumping when the board re-renders.
const dust = Array.from(
  { length: 28 },
  (_, i) =>
    ({
      left: 16 + ((i * 37) % 72) + "%",
      top: 14 + ((i * 23) % 78) + "%",
      width: 1.6 + (i % 4) * 0.75,
      animationDuration: 4.6 + ((i * 13) % 39) / 10 + "s",
      animationDelay: -(i * 1.73) + "s",
      "--sway": ((i * 17) % 43) - 21 + "px",
      "--rise": -34 - ((i * 19) % 49) + "px",
    }) as React.CSSProperties,
);

const storageKey = "lhu.fit.saved";
export default function Board({ rows, meta }: { rows: Row[]; meta: Row }) {
  const [expanded, expand] = useState(false),
    [modal, show] = useState(""),
    [item, choose] = useState<Row>(),
    [page, go] = useState(0),
    [query, search] = useState(""),
    [category, filter] = useState(""),
    [status, setStatus] = useState(""),
    [onlySaved, limit] = useState(false),
    [saved, save] = useState<number[]>([]),
    [zoom, scale] = useState(1),
    [hover, focus] = useState(0),
    [storageError, failed] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const [small, compact] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const mq = matchMedia("(max-width: 760px), (max-height: 530px)");
    const update = () => compact(mq.matches);
    update();
    mq.addEventListener("change", update);
    try {
      const list = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(list)) save(list.filter(Number.isInteger));
    } catch {
      failed(true);
    }
    const timer = setInterval(() => tick((t) => t + 1), 15000);
    return () => {
      mq.removeEventListener("change", update);
      clearInterval(timer);
    };
  }, []);
  function toggle(id: number) {
    const next = saved.includes(id)
      ? saved.filter((v) => v !== id)
      : [...saved, id];
    save(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      failed(true);
    }
  }
  useEffect(() => {
    if (!expanded) return;
    const outside = document.querySelectorAll<HTMLElement>(
      ".student-home > .portal, .student > footer",
    );
    outside.forEach((el) => (el.inert = true));
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !modal) expand(false);
    };
    document.addEventListener("keydown", key);
    return () => {
      outside.forEach((el) => (el.inert = false));
      document.removeEventListener("keydown", key);
    };
  }, [expanded, modal]);
  const norm = (x: string) =>
    x
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replaceAll("đ", "d");
  const results = rows
    .filter(
      (s) =>
        (!onlySaved || saved.includes(s.id)) &&
        (!category || category === s.category) &&
        (!status ||
          (status === "Sắp hết hạn" ? urgent(s) : phase(s) === status)) &&
        norm(s.title).includes(norm(query.trim())),
    )
    .sort(
      (a, b) => Number(phase(b) === "Đang mở") - Number(phase(a) === "Đang mở"),
    );
  const sponsors = Array.from(
    new Set(
      rows
        .filter((s) => !s.demo && s.sponsor?.trim())
        .map((s) => s.sponsor.trim()),
    ),
  );
  const pages = Math.ceil(results.length / 9),
    current = Math.max(0, Math.min(page, pages - 1));
  const pins = results.slice(current * 9, current * 9 + 9),
    n = pins.length;
  const points = small
    ? pins.map((_, i) => [
        n === 1 ? 50 : i % 2 ? 74 : 26,
        ((i + 0.7) * 100) / (n + 0.4),
      ])
    : positions[n];
  const active = !!(category || status || query || onlySaved);
  function reset() {
    limit(false);
    filter("");
    setStatus("");
    search("");
    go(0);
    scale(1);
  }
  function open(name: string) {
    focus(0);
    show(name);
  }
  const drag = useRef<{
    x: number;
    y: number;
    l: number;
    t: number;
    active: boolean;
  } | null>(null);
  useLayoutEffect(() => {
    const el = view.current!;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = zoom === 1 ? 0 : (el.scrollHeight - el.clientHeight) / 2;
    focus(0);
  }, [zoom, current, small, expanded, query, category, status, onlySaved]);
  const utility = links
    .filter(([k]) => k !== "nhan-tin")
    .map(([k, v]) => ["/" + k, v]);
  utility.splice(2, 0, ["saved", "Học bổng đã lưu"]);
  const menu = [
    ["/", "Trang chủ"],
    ["/tra-cuu", "Tra cứu hồ sơ"],
  ];
  function nav([href, label]: string[], i: number, drawer = false) {
    const inside = (
      <>
        {drawer && <small>{String(i + 1).padStart(2, "0")}</small>}
        {label}
      </>
    );
    return href === "saved" ? (
      <button
        key={href}
        onClick={() => {
          reset();
          limit(true);
          show("");
        }}
      >
        {inside}
      </button>
    ) : (
      <Link
        key={href}
        href={href}
        onClick={() => {
          show("");
          if (href === "/") {
            reset();
            expand(false);
          }
        }}
      >
        {inside}
      </Link>
    );
  }
  const subscribe = (
    <Link className="bd-sub" href="/nhan-tin">
      Nhận thông báo
    </Link>
  );
  const close = () => show("");
  const tools = (
    <>
      <button onClick={() => open("search")}>
        <Icon name="search" size={16} />
        Tìm kiếm &amp; bộ lọc
      </button>
      <Link href="/hoc-bong">Danh sách</Link>
    </>
  );
  return (
    <section
      className={"bd" + (expanded ? " bd-expanded" : "")}
      aria-label="Bảng học bổng FIT"
    >
      <div className="bd-bar">
        <Link
          className="bd-brand"
          href="/"
          onClick={() => {
            reset();
            expand(false);
          }}
        >
          {meta.logo && meta.logo !== "/lhu.png" ? (
            <img src={meta.logo} alt="" />
          ) : (
            <span aria-hidden="true" />
          )}
          <h1>
            <small>Đại học Lạc Hồng</small>Bảng học bổng FIT
          </h1>
        </Link>
        <div
          className="bd-wide"
          role="navigation"
          aria-label="Điều hướng sinh viên"
        >
          {menu.map((x, i) => nav(x, i))}
          <details
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                e.currentTarget.open = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.open = false;
            }}
          >
            <summary>Lịch &amp; tiện ích ⌄</summary>
            <div
              onClick={(e) =>
                e.currentTarget.closest("details")?.removeAttribute("open")
              }
            >
              {utility.map((x, i) => nav(x, i))}
            </div>
          </details>
          {subscribe}
        </div>
        <div className="bd-compact">
          <button aria-label="Tìm kiếm và lọc" onClick={() => open("search")}>
            <Icon name="search" />
            <span>Tìm kiếm</span>
          </button>
          <button aria-label="Mở menu" onClick={() => open("drawer")}>
            <Icon name="menu" />
            Menu
          </button>
          {expanded && (
            <button
              aria-label="Thoát toàn màn hình"
              onClick={() => expand(false)}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      </div>
      {!!rows.length && (
        <div className="bd-info">
          <small className="bd-intro">
            Tìm học bổng và nộp hồ sơ trực tuyến
          </small>
          <span role="status">
            {pages > 1
              ? (n === 1 ? "" : current * 9 + 1 + "–") +
                (current * 9 + n) +
                " / "
              : ""}
            {results.length} học bổng
            {rows.some((s) => s.demo) && <em> - Có dữ liệu mẫu</em>}
          </span>
          {active ? (
            <button className="bd-reset" onClick={reset}>
              {onlySaved ? "Đã lưu" : status || "Đã lọc"} - Xóa bộ lọc ×
            </button>
          ) : (
            <button
              className="bd-urgent"
              data-empty={!rows.some(urgent)}
              onClick={() => {
                setStatus("Sắp hết hạn");
                go(0);
                scale(1);
              }}
            >
              Sắp hết hạn <b>{rows.filter(urgent).length}</b>
            </button>
          )}
          <Link href="/hoc-bong?sort=new">Mới đăng</Link>
          <Link href="/lich-hoc-bong">Xem lịch</Link>
          <button onClick={() => open("groups")}>Nhóm học bổng</button>
          {sponsors.length > 0 && (
            <button onClick={() => open("sponsors")}>Nhà tài trợ</button>
          )}
        </div>
      )}
      <div
        className="bd-view"
        style={{ cursor: zoom > 1 ? "grab" : "auto" }}
        ref={view}
        tabIndex={0}
        aria-label="Kéo hoặc dùng phím mũi tên để di chuyển khi phóng to"
        onPointerDown={(e) => {
          drag.current = null;
          if (e.pointerType !== "mouse" || zoom === 1 || e.button !== 0) return;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            l: e.currentTarget.scrollLeft,
            t: e.currentTarget.scrollTop,
            active: false,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.buttons) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (!d.active && Math.hypot(dx, dy) < 5) return;
          d.active = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.scrollTo(d.l - dx, d.t - dy);
          focus(0);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <div
          className={"bd-map" + (hover ? " bd-hover" : "")}
          style={
            {
              width: zoom * 100 + "%",
              height: zoom * 100 + "%",
              minHeight: small
                ? Math.max(250, n * 94 + 120) * zoom
                : 495 * zoom,
              "--bd-scale": zoom,
            } as React.CSSProperties
          }
        >
          <Threads points={points} />
          {pins.map((s, i) => (
            <div
              key={s.id}
              className={
                "bd-pos" +
                (points[i][1] > 65 ? " bd-low" : "") +
                (urgent(s) ? " soon" : "") +
                (hover === s.id ? " lit" : "")
              }
              style={{ left: points[i][0] + "%", top: points[i][1] + "%" }}
            >
              {hover === s.id && (
                <div className="bd-dust" aria-hidden="true">
                  {dust.map((style, j) => (
                    <i key={j} style={style} />
                  ))}
                </div>
              )}
              <button
                className="bd-pin"
                aria-label={
                  s.title +
                  " - " +
                  (urgent(s) ? "Sắp hết hạn" : phase(s)) +
                  " - " +
                  (s.deadline_label ||
                    (s.source && !s.deadline_at
                      ? "Tuyển sinh 2026"
                      : shortDate(s.deadline_at)))
                }
                onMouseEnter={() => {
                  if (matchMedia("(hover:hover)").matches) focus(s.id);
                }}
                onMouseLeave={() => focus(0)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible")) focus(s.id);
                }}
                onBlur={() => focus(0)}
                onClick={() => {
                  choose(s);
                  open("paper");
                }}
              >
                <img draggable={false} src={picture(s)} alt="" />
                <strong>{s.title.replace(/^học bổng\s+/i, "")}</strong>
                <span>
                  {s.source && !s.deadline_at ? (
                    s.deadline_label ? (
                      "Đã đóng - QHQT"
                    ) : s.closed ? (
                      "Đã đóng"
                    ) : (
                      "Nhận hồ sơ tại FIT"
                    )
                  ) : (
                    <>
                      {urgent(s)
                        ? "Sắp hết hạn"
                        : phase(s) === "Đang mở"
                          ? "Hạn"
                          : phase(s) === "Sắp mở"
                            ? "Mở"
                            : "Đã đóng"}{" "}
                      -{" "}
                      {shortDate(
                        phase(s) === "Sắp mở" ? s.open_at : s.deadline_at,
                      )}
                    </>
                  )}
                </span>
                <small>
                  {amount(s)}
                  {s.quota ? " - " + s.quota + " suất" : ""}
                </small>
              </button>
            </div>
          ))}
          {!n && (
            <div className="bd-empty">
              {!rows.length ? (
                <>
                  <strong>Chưa có học bổng được công bố</strong>
                  <p>Đăng ký để nhận email khi có học bổng mới.</p>
                  <Link href="/nhan-tin">Nhận thông báo</Link>
                </>
              ) : (
                <>
                  <strong>
                    {onlySaved
                      ? "Không có học bổng đã lưu phù hợp."
                      : status === "Sắp hết hạn" && !query && !category
                        ? "Không có học bổng đang mở nào hết hạn trong 14 ngày tới."
                        : "Không tìm thấy học bổng phù hợp."}
                  </strong>
                  <button onClick={reset}>Xem tất cả học bổng</button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="bd-bottom">
        {n > 0 && (
          <div className="bd-zoom">
            <button
              aria-label="Thu nhỏ"
              disabled={zoom <= 1}
              onClick={() =>
                scale(Math.max(1, Math.round(zoom * 100 - 25) / 100))
              }
            >
              −
            </button>
            <input
              aria-label="Mức phóng to"
              type="range"
              min="1"
              max="2"
              step=".05"
              value={zoom}
              onChange={(e) => scale(+e.target.value)}
            />
            <button
              aria-label="Phóng to"
              disabled={zoom >= 2}
              onClick={() =>
                scale(Math.min(2, Math.round(zoom * 100 + 25) / 100))
              }
            >
              +
            </button>
            {zoom > 1 && <button onClick={() => scale(1)}>Đặt lại</button>}
          </div>
        )}
        {pages > 1 && (
          <div className="bd-pages">
            <button
              disabled={!current}
              aria-label="Trang trước"
              onClick={() => {
                go(current - 1);
                scale(1);
              }}
            >
              ‹
            </button>
            <span aria-live="polite">
              Trang {current + 1}/{pages}
            </span>
            <button
              disabled={current === pages - 1}
              aria-label="Trang sau"
              onClick={() => {
                go(current + 1);
                scale(1);
              }}
            >
              ›
            </button>
          </div>
        )}
        <div className="bd-tools">{tools}</div>
        {!expanded && (
          <button aria-label="Mở rộng bảng" onClick={() => expand(true)}>
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M2 9V2H9 M15 2H22V9 M22 15V22H15 M9 22H2V15" />
            </svg>
          </button>
        )}
      </div>
      {modal === "sponsors" && (
        <Modal label="Nhà tài trợ" kind="bd-search" close={close}>
          <h2>Nhà tài trợ học bổng</h2>
          {sponsors.map((name) => (
            <p key={name}>{name}</p>
          ))}
        </Modal>
      )}
      {modal === "drawer" && (
        <Modal label="Menu" kind="bd-drawer" close={close}>
          <h2>Cổng học bổng FIT</h2>
          {[...menu, ...utility].map((x, i) => nav(x, i, true))}
          {subscribe}
        </Modal>
      )}
      {modal === "paper" && item && (
        <Modal label={item.title} kind="bd-paper" close={close}>
          <Paper
            item={item}
            logo={meta.logo}
            saved={saved.includes(item.id)}
            toggle={() => toggle(item.id)}
          />
          <small role="status">
            {storageError
              ? "Chỉ lưu tạm trong phiên này."
              : saved.includes(item.id)
                ? "Đã lưu trên thiết bị này."
                : ""}
          </small>
        </Modal>
      )}
      {modal === "groups" && (
        <Modal label="Nhóm học bổng" kind="bd-search" close={close}>
          <h2>Học bổng theo nhóm</h2>
          <p>
            Chọn một nhóm để xem điều kiện, chuẩn bị minh chứng và đăng ký trực
            tuyến tại Khoa.
          </p>
          <div style={{ display: "grid", gap: 10 }}>
            {names(meta, "category").map((c: Row) => (
              <button
                key={c.code}
                className="secondary"
                onClick={() => {
                  reset();
                  filter(c.code);
                  close();
                }}
              >
                {c.name} - {rows.filter((s) => s.category === c.code).length}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal === "search" && (
        <Modal label="Tìm học bổng" kind="bd-search" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              go(0);
              scale(1);
              close();
            }}
          >
            <h2>Tìm học bổng</h2>
            <label>
              Tên học bổng
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder="Tìm theo tên học bổng…"
              />
            </label>
            <label>
              Nhóm
              <select value={category} onChange={(e) => filter(e.target.value)}>
                <option value="">Tất cả nhóm</option>
                {(meta.catalogs
                  ? names(meta, "category")
                  : Object.entries(groups).map(([code, name]) => ({
                      code,
                      name,
                    }))
                ).map((c: Row) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Trạng thái
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">Tất cả</option>
                {["Đang mở", "Sắp mở", "Sắp hết hạn", "Đã đóng", "Tra cứu"].map(
                  (x) => (
                    <option key={x}>{x}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={onlySaved}
                onChange={(e) => limit(e.target.checked)}
              />{" "}
              Chỉ xem học bổng đã lưu trên thiết bị
            </label>
            <div className="bd-foot">
              <button className="secondary" type="button" onClick={reset}>
                Đặt lại
              </button>
              <button>Xem {results.length} kết quả</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
