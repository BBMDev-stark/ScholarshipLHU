"use client";
import { useFeedback } from "./common";
import { useEffect, useState } from "react";
import Link from "next/link";
import { amount, date, groups, phase, Row, statuses, time } from "@/lib/shared";
import { api, Icon, Input, names, Notice, useData, Wait } from "./common";
import { ScholarshipBody } from "./ScholarshipBody";
import Board from "./Board";
import Application from "./Application";
import Admin from "./Admin";
import { Explore, links } from "./Explore";

function Brand({ logo, admin = false }: { logo?: string; admin?: boolean }) {
  return (
    <Link href={admin ? "/admin" : "/"} className="brand">
      <img className="logo" src={logo || "/lhu.png"} alt="Đại học Lạc Hồng" />
      <span>
        {admin ? "Quản trị học bổng" : "Cổng học bổng FIT"}
        <small>{admin ? "ĐẠI HỌC LẠC HỒNG" : "Trường Đại học Lạc Hồng"}</small>
      </span>
    </Link>
  );
}
function categoryName(s: Row, meta: Row) {
  return (
    names(meta, "category").find((c: Row) => c.code === s.category)?.name ||
    groups[s.category] ||
    s.category
  );
}
function Card({ s, meta }: { s: Row; meta: Row }) {
  return (
    <Link href={"/hoc-bong/" + s.slug} className={"card " + s.category}>
      <img
        src={s.cover || "/lhu-graduation.jpg"}
        alt=""
        className="listing-photo"
      />
      <div className="cardtop">
        <small className="category">{categoryName(s, meta)}</small>

        <span className={"badge " + (phase(s) === "Đang mở" ? "green" : "")}>
          {phase(s)}
        </span>
      </div>
      <h3>{s.title}</h3>
      <div className="cardmoney">
        {amount(s)}{" "}
        <small>
          {s.quota ? " - " + s.quota + " suất" : s.source ? "" : " / suất"}
        </small>
      </div>
      <div className="cardfoot">
        <span>
          {s.source && !s.deadline_at
            ? s.deadline_label || "Tuyển sinh 2026"
            : "Hạn nộp " + date(s.deadline_at)}
        </span>
        <strong>Chi tiết</strong>
      </div>
    </Link>
  );
}
function List({ meta }: { meta: Row }) {
  const [expanded, expand] = useState(false);
  const [v, set] = useState<Row>({}),
    [page, P] = useState(1);
  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(location.search);
      const index = Number(params.get("page"));
      P(Number.isInteger(index) && index > 0 ? index : 1);
      params.delete("page");
      set(Object.fromEntries(params));
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const { data, error } = useData(
    "scholarships?" + new URLSearchParams({ ...v, page: String(page) }),
  );
  const applyFilters = (next: Row, index = 1) => {
    const params = new URLSearchParams(next);
    if (index > 1) params.set("page", String(index));
    history.replaceState(
      history.state,
      "",
      "/hoc-bong" + (params.size ? "?" + params : ""),
    );
    P(index);
    set(next);
  };
  useEffect(() => {
    if (data && page > 1 && !data.rows.length) applyFilters(v);
  }, [data]);
  const update = (k: string, x: string) => {
    const next = { ...v, [k]: x };
    if (!x) delete next[k];
    applyFilters(next);
  };
  const filterCount = ["category", "status", "major", "cohort"].filter(
    (k) => v[k],
  ).length;
  return (
    <main className="wrap student-list">
      <div className="sectionhead">
        <h1>Danh sách học bổng</h1>
        <Link href="/goi-y">Gợi ý cho bạn</Link>
      </div>
      <div className="listing-bar">
        <input
          aria-label="Tìm học bổng"
          placeholder="Tìm theo tên học bổng…"
          value={v.q || ""}
          onChange={(e) => update("q", e.target.value)}
        />
        <button
          className="secondary"
          aria-controls="listing-options"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          Bộ lọc{filterCount ? " (" + filterCount + ")" : ""}{" "}
          {expanded ? "−" : "+"}
        </button>
        <select
          aria-label="Sắp xếp"
          value={v.sort || ""}
          onChange={(e) => update("sort", e.target.value)}
        >
          <option value="">Hạn gần nhất</option>
          <option value="new">Mới nhất</option>
          <option value="value">Giá trị cao nhất</option>
        </select>
      </div>
      <div id="listing-options" hidden={!expanded}>
        {[
          ["category", "Nhóm", names(meta, "category")],
          ["status", "Trạng thái", ["Đang mở", "Sắp mở", "Đã đóng", "Tra cứu"]],
          ["major", "Ngành", names(meta, "major")],
          ["cohort", "Khóa", names(meta, "cohort")],
        ].map(([k, label, opts]: any) => (
          <select
            key={k}
            value={v[k] || ""}
            aria-label={label}
            onChange={(e) => update(k, e.target.value)}
          >
            <option value="">{label}</option>
            {opts.map((o: any) => (
              <option
                key={o.code || o}
                value={k === "category" || k === "sort" ? o.code : o.name || o}
              >
                {o.name || o}
              </option>
            ))}
          </select>
        ))}
      </div>
      {data ? (
        <>
          <div className="result-count" aria-live="polite">
            <b>{data.total} học bổng</b>
            {(Object.keys(v).length > 0 || page > 1) && (
              <button className="secondary" onClick={() => applyFilters({})}>
                Xóa bộ lọc
              </button>
            )}
          </div>
          <div className="cards">
            {data.rows.map((s: Row) => (
              <Card key={s.id} s={s} meta={meta} />
            ))}
          </div>
          {!data.total && <p>Chưa tìm thấy học bổng phù hợp.</p>}
          {data.total > 12 && (
            <div className="actions">
              {Array.from({ length: Math.ceil(data.total / 12) }, (_, i) => (
                <button
                  key={i}
                  disabled={page === i + 1}
                  onClick={() => {
                    applyFilters(v, i + 1);
                    window.scrollTo(0, 0);
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <Wait error={error} />
      )}
    </main>
  );
}
function Detail({ slug, meta }: { slug: string; meta: Row }) {
  const { data: s, error } = useData("scholarships/" + slug);
  const [saveError, setSaveError] = useState(false);
  const [saved, setSaved] = useState(false);
  const key = "lhu.fit.saved";
  function ids(): number[] {
    try {
      const a = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  }
  useEffect(() => {
    if (s) setSaved(ids().includes(s.id));
  }, [s]);
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    if (!s) return;
    api("scholarships/" + s.id + "/views", "POST").catch(() => {});
    const tm = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(tm);
  }, [s]);
  if (!s) return <Wait error={error} />;
  const seconds = Math.max(
    0,
    Math.floor((+new Date(s.deadline_at) - now) / 1000),
  );
  return (
    <main className="wrap">
      <Link className="back-home" href="/">
        ← Về trang chủ
      </Link>
      <div className="scholarship-title">
        <span className="eyebrow">
          {categoryName(s, meta)} - {s.year}
        </span>
        <h1>{s.title}</h1>
        {s.sponsor && <span>{s.sponsor}</span>}
        {s.demo && <small className="badge">Dữ liệu minh họa</small>}
      </div>
      <div className="detailgrid">
        <ScholarshipBody s={s} />
        <aside className="panel sticky">
          <span
            className={
              "badge" + (phase(s) === "Đang mở" && !s.full ? " green" : "")
            }
          >
            {s.full
              ? "Đã đủ hồ sơ"
              : s.fit_intake && phase(s) === "Đang mở"
                ? "FIT đang nhận hồ sơ"
                : phase(s)}
          </span>
          <h2>{amount(s)}</h2>
          <p>{s.quota || "Chưa công bố số"} suất học bổng</p>
          <hr />
          {!s.deadline_at ? (
            <>
              <p>{s.deadline_label || "LHU chưa nêu hạn nộp cho diện này."}</p>
              <p>
                Công bố kết quả
                <br />
                <b>
                  {s.announced_at
                    ? time(s.announced_at)
                    : s.result_at
                      ? "Dự kiến " + time(s.result_at)
                      : "Chưa công bố"}
                </b>
              </p>
            </>
          ) : (
            <>
              <p>
                Mở đăng ký
                <br />
                <b>{time(s.open_at)}</b>
              </p>
              <p>
                Hạn nộp
                <br />
                <b>{time(s.deadline_at)}</b>
              </p>
              <p>
                Công bố kết quả
                <br />
                <b>
                  {s.announced_at
                    ? time(s.announced_at)
                    : s.result_at
                      ? "Dự kiến " + time(s.result_at)
                      : "Chưa công bố"}
                </b>
              </p>
            </>
          )}
          {s.full ? (
            <p className="notice">Đã đủ số lượng hồ sơ.</p>
          ) : (
            phase(s) === "Đang mở" && (
              <>
                {s.deadline_at && (
                  <p>
                    Còn {Math.floor(seconds / 86400)} ngày{" "}
                    {Math.floor(seconds / 3600) % 24} giờ{" "}
                    {Math.floor(seconds / 60) % 60} phút {seconds % 60} giây
                  </p>
                )}
                <Link className="btn" href={"/hoc-bong/" + slug + "/dang-ky"}>
                  {s.fit_intake ? "Đăng ký tại FIT →" : "Đăng ký ngay →"}
                </Link>
              </>
            )
          )}
          <button
            style={{ marginTop: 12 }}
            className="secondary"
            aria-pressed={saved}
            onClick={() => {
              const others = ids().filter((id) => id !== s.id);
              try {
                localStorage.setItem(
                  key,
                  JSON.stringify(saved ? others : [...others, s.id]),
                );
                setSaved(!saved);
                setSaveError(false);
              } catch {
                setSaveError(true);
              }
            }}
          >
            {saved ? "Bỏ lưu" : "Lưu học bổng"}
          </button>
          {saveError && (
            <small role="status">
              Trình duyệt chưa cho phép lưu trên thiết bị này.
            </small>
          )}
        </aside>
      </div>
    </main>
  );
}
function Lookup() {
  const [busy, lock] = useState(false);
  function change(next: Row) {
    set(next);
    R(null);
    M("");
  }
  const [v, set] = useState<Row>({}),
    [rows, R] = useState<Row[] | null>(null),
    [msg, M, tone] = useFeedback();
  useEffect(() => {
    if (new URLSearchParams(location.search).get("updated") === "1")
      M("Đã nhận minh chứng bổ sung và chuyển hồ sơ sang Đang xét.");
  }, []);
  return (
    <main className="narrow lookup">
      <span className="eyebrow">HỒ SƠ SINH VIÊN</span>
      <h1>Tra cứu đơn đăng ký</h1>
      <p>Nhập MSSV và email bạn đã dùng để nộp hồ sơ.</p>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          lock(true);
          M("");
          R(null);
          try {
            R(await api("applications/lookup", "POST", v));
          } catch (e: any) {
            M(e.message,"error");
          } finally {
            lock(false);
          }
        }}
      >
        <Input
          label="Mã số sinh viên"
          k="student_id"
          pattern="[0-9]{9}"
          required
          v={v}
          set={change}
          disabled={busy}
        />
        <Input
          label="Email"
          k="email"
          type="email"
          required
          v={v}
          set={change}
          disabled={busy}
        />
        <button disabled={busy}>{busy ? "Đang xử lý…" : "Tra cứu"}</button>
      </form>
      <Notice tone={tone} text={msg} />
      {rows?.length === 0 && <p>Chưa tìm thấy đơn với thông tin này.</p>}
      {rows?.map((r) => (
        <div className="panel" key={r.code}>
          <small>{r.code}</small>
          <h3>{r.title}</h3>
          <b className={"student-status " + r.status}>{statuses[r.status]}</b>
          {!r.note_to_student &&
            ["REJECTED", "NEED_MORE"].includes(r.status) && (
              <p>
                Khoa chưa nhập ghi chú. Vui lòng liên hệ Khoa và cung cấp mã đơn
                để được hướng dẫn.
              </p>
            )}
          {r.note_to_student && (
            <p className="feedback">
              <b>
                {r.status === "REJECTED"
                  ? "Lý do không đạt"
                  : r.status === "NEED_MORE"
                    ? "Yêu cầu bổ sung"
                    : "Ghi chú của Khoa"}
              </b>
              <br />
              {r.note_to_student}
            </p>
          )}
          <details className="student-history">
            <summary>Lịch sử xử lý hồ sơ</summary>
            <ol>
              <li>Nộp hồ sơ - {time(r.created_at)}</li>
              {r.history?.map((event: Row, index: number) => (
                <li key={index}>
                  {time(event.at)} - {statuses[event.status]}
                  {event.note && <p>{event.note}</p>}
                </li>
              ))}
            </ol>
          </details>
          {r.status === "NEED_MORE" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                if (busy) return;
                lock(true);
                M("");
                form.set("data", JSON.stringify({ ...v, code: r.code }));
                try {
                  const result = await api(
                    "applications/supplement",
                    "POST",
                    form,
                  );
                  R(
                    rows.map((item) =>
                      item.code === r.code
                        ? {
                            ...item,
                            status: result.status,
                            history: [...(item.history || []), result.event],
                            note_to_student: "Đã nhận minh chứng bổ sung.",
                          }
                        : item,
                    ),
                  );
                  M("Đã nhận minh chứng bổ sung cho đơn " + r.code);
                } catch (err: any) {
                  M(err.message,"error");
                } finally {
                  lock(false);
                }
              }}
            >
              <label className="field">
                Minh chứng bổ sung
                <input
                  type="file"
                  name="files"
                  disabled={busy}
                  multiple
                  required
                  accept=".pdf,.jpg,.jpeg,.png"
                />
              </label>
              <button disabled={busy}>Gửi bổ sung</button>
            </form>
          )}
        </div>
      ))}
    </main>
  );
}
export default function Site({
  path: p,
  home,
  initialMeta,
}: {
  path: string[];
  home: Row[];
  initialMeta?: Row;
}) {
  const { data, error } = useData("meta", initialMeta),
    meta = data || {},
    [menu, show] = useState(false),
    [code, C] = useState<string | null>(null);
  useEffect(() => {
    C(new URLSearchParams(location.search).get("code") || "");
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") show(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menu]);
  if (p[0] === "admin") {
    if (!data) return <Wait error={error} />;
    if (meta.actor) return <Admin path={p.slice(1)} meta={meta} />;
    return (
      <div className="fit-entry">
        <header>
          <div className="wrap nav admin-header">
            <Brand logo={meta.logo} admin />
            <a
              className="adminlink"
              href="/"
              target="_blank"
              rel="noopener"
              aria-label="Trang sinh viên (mở trong thẻ mới)"
              title="Mở trang sinh viên trong thẻ mới"
            >
              Trang sinh viên
              <span aria-hidden="true">↗</span>
            </a>
          </div>
        </header>
        <Admin path={p.slice(1)} meta={meta} />
      </div>
    );
  }
  return (
    <div className="student">
      {!!p.length && (
        <header>
          <div className="wrap nav">
            <Brand logo={meta.logo} />
            <button
              className="mobile"
              onClick={() => show(!menu)}
              aria-label={menu ? "Đóng menu" : "Mở menu"}
              aria-expanded={menu}
              aria-controls="student-nav"
            >
              <Icon name={menu ? "close" : "menu"} />
            </button>
            <nav
              id="student-nav"
              aria-label="Điều hướng sinh viên"
              className={menu ? "opened" : ""}
            >
              {[
                ["/", "Trang chủ"],
                ["/tra-cuu", "Tra cứu hồ sơ"],
                ["/lich-hoc-bong", "Lịch & tiện ích"],
              ].map(([h, l]) => (
                <Link
                  className={
                    "/" + (p[0] || "") === h.split("?")[0] ||
                    (h === "/lich-hoc-bong" &&
                      p[0] !== "nhan-tin" &&
                      links.some(([key]) => key === p[0]))
                      ? "active"
                      : ""
                  }
                  onClick={() => show(false)}
                  key={h}
                  href={h}
                >
                  {l}
                </Link>
              ))}
              <Link
                className="subscribe-link"
                href="/nhan-tin"
                onClick={() => show(false)}
              >
                Nhận thông báo
              </Link>
            </nav>
          </div>
        </header>
      )}
      {links.some(([key]) => key === p[0]) ? (
        <Explore page={p[0]} meta={meta} />
      ) : !p.length ? (
        <main className="student-home">
          <Board rows={home} meta={meta} />
        </main>
      ) : p[0] === "hoc-bong" && !p[1] ? (
        <List meta={meta} />
      ) : p[0] === "hoc-bong" && p.length === 2 ? (
        <Detail slug={p[1]} meta={meta} />
      ) : p[2] === "dang-ky" || p[0] === "sua-don" ? (
        <Application
          slug={p[0] === "hoc-bong" ? p[1] : undefined}
          token={p[0] === "sua-don" ? p[1] : undefined}
          meta={meta}
        />
      ) : p[0] === "tra-cuu" ? (
        <Lookup />
      ) : p[0] === "dang-ky-thanh-cong" ? (
        <main className="narrow panel receipt">
          {code === null ? (
            <Wait />
          ) : !code ? (
            <h1>Chưa có mã hồ sơ</h1>
          ) : (
            <>
              <span className="eyebrow">ĐÃ TIẾP NHẬN</span>
              <h1>Nộp hồ sơ thành công</h1>
              <p>Mã đơn của bạn</p>
              <h2>{code}</h2>
              <p>Hãy lưu mã đơn để đối chiếu và kiểm tra hộp thư xác nhận.</p>
            </>
          )}
          <Link className="btn" href="/tra-cuu">
            Tra cứu hồ sơ →
          </Link>
        </main>
      ) : (
        <main className="wrap">
          <h1>Không tìm thấy trang</h1>
          <Link href="/">Về trang chủ</Link>
        </main>
      )}
      {!!p.length && (
        <footer>
          <div className="wrap">
            <div>
              <strong>{meta.faculty || "Khoa Công nghệ thông tin"}</strong>
              <br />
              Trường Đại học Lạc Hồng
            </div>
            <div className="actions">
              <Link href="/nhan-tin">Nhận tin</Link>
              <Link href="/ho-so-mau">Hồ sơ mẫu</Link>
              <Link href="/giang-vien">Giảng viên</Link>
            </div>
            <a href="https://lhu.edu.vn/21/50557/LHU-vinh-danh-hon-620-tan-Khoa-va-lan-toa-yeu-thuong-trong-Le-trao-bang-tot-nghiep-2025.html">
              Ảnh lễ tốt nghiệp - LHU
            </a>
          </div>
        </footer>
      )}
    </div>
  );
}
