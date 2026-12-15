"use client";
import { useFeedback } from "./common";
import { useConfirm, batchQuestion } from "./Confirmation";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Input, Notice, useData, Wait } from "./common";
import { clock, ResultStatus } from "./AdminDashboard";
import type { ReviewSet } from "./Review";
import { Row, statuses, date } from "@/lib/shared";
import { PublishResults } from "./Publication";
import { StatusForm } from "./Review";

export function ApplicationQueue({
  review,
  full,
  open,
}: {
  review: boolean;
  full: boolean;
  open: (selection: ReviewSet) => void;
}) {
  const ask = useConfirm();
  const params = useSearchParams();
  const publication = review && params.get("status") === "unpublished";
  const empty = {
    year: "",
    scholarship: "",
    q: "",
    class: "",
    status: publication ? "unpublished" : review ? "pending" : "",
    order: review ? "oldest" : "newest",
    page: "1",
    size: "20",
    recent: "",
  };
  const [filters, setFilters] = useState({
    ...empty,
    q: params.get("q") || "",
    class: params.get("class") || "",
    recent: params.get("recent") || "",
    size: params.get("size") || "20",
    year: params.get("year") || "",
    scholarship: params.get("scholarship") || "",
    status: params.get("status") ?? empty.status,
  });

  const [expanded, expand] = useState(
    !!filters.class || !!filters.year || !!filters.recent,
  );
  const options = useData("admin/application-options");
  const [ids, select] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, message, tone] = useFeedback();
  function choose(next: number[]) {
    message("");
    select(next);
  }
  const initial = { status: "REVIEWING", notify: true };
  const [draft, edit] = useState<Row>(initial);
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<Row | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const updated = () => {
      select([]);
      refresh((x) => x + 1);
      message("Đã lưu hồ sơ.");
    };
    window.addEventListener("fit-review", updated);
    return () => window.removeEventListener("fit-review", updated);
  }, []);
  useEffect(() => {
    let active = true;
    setResult(null);
    setError("");
    const task = setTimeout(
      () => {
        api("admin/applications?" + new URLSearchParams(filters))
          .then((r) => {
            if (active) setResult(r);
          })
          .catch((e) => {
            if (active) setError(e.message);
          });
      },
      filters.q || filters.class ? 220 : 0,
    );
    return () => {
      active = false;
      clearTimeout(task);
    };
  }, [filters, revision]);
  const change = (values: Partial<typeof empty>) => {
    setFilters((f) => ({ ...f, page: "1", ...values }));
    select([]);
    message("");
    edit(initial);
  };
  const programs: Row[] = options.data || [];
  const years = Array.from(
    new Set<string>(
      [filters.year, ...programs.map((r) => r.year)].filter(Boolean),
    ),
  )
    .sort()
    .reverse();
  const views = [
    ["Tất cả hồ sơ", "", "total"],
    ["Mới nhận", "RECEIVED", "received"],
    ["Đang xét", "REVIEWING", "reviewing"],
    ["Cần bổ sung", "NEED_MORE", "supplement"],
    ["Đã xét", "decided", "decided"],
    ["Chờ công bố", "unpublished", "unpublished"],
  ];
  const rows: Row[] = result?.rows || [];
  const all = rows.length > 0 && ids.length === rows.length;
  function destination(path: string, status?: string) {
    const params = new URLSearchParams();
    if (filters.year) params.set("year", filters.year);
    if (filters.scholarship) params.set("scholarship", filters.scholarship);
    for (const k of ["q", "class", "size", "recent"] as const)
      if (filters[k]) params.set(k, filters[k]);
    if (status) params.set("status", status);
    return "/admin/" + path + (params.size ? "?" + params : "");
  }
  async function save() {
    if (busy || !ids.length || !draft.status) return;
    if (!(await ask(batchQuestion(ids.length, draft)))) return;
    setBusy(true);
    message("");
    try {
      await api("admin/applications/bulk-status", "PATCH", {
        ...draft,
        ids,
        versions: Object.fromEntries(
          rows
            .filter((r) => ids.includes(r.id))
            .map((r) => [r.id, r.updated_at]),
        ),
      });
      window.dispatchEvent(new Event("fit-review"));
      message("Đã cập nhật " + ids.length + " hồ sơ.");
      edit(initial);
    } catch (e: any) {
      message(e.message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fit-inbox" inert={busy} aria-busy={busy}>
      <div className="sectionhead">
        <h1>Quản lý hồ sơ</h1>
        <div className="actions">
          {full && !!result?.total && (
            <a
              className="btn"
              href={
                "/api/admin/application-export?" + new URLSearchParams(filters)
              }
            >
              Xuất Excel theo bộ lọc
            </a>
          )}
          <button
            className="secondary"
            onClick={() => {
              change({ page: filters.page });
              refresh((x) => x + 1);
              window.dispatchEvent(new Event("fit-count"));
            }}
          >
            Làm mới
          </button>
        </div>
      </div>
      <nav className="fit-views" aria-label="Quản lý hồ sơ">
        {views.map(([label, state, key]) => (
          <a
            key={key}
            aria-current={filters.status === state ? "page" : undefined}
            href={destination(state ? "xet-duyet" : "ho-so", state)}
          >
            {label} {result && "(" + result.counts[key] + ")"}
          </a>
        ))}
        <a
          href={destination("xet-duyet")}
          aria-current={filters.status === "pending" ? "page" : undefined}
        >
          Xét duyệt{" "}
          {result &&
            "(" + (result.counts.received + result.counts.reviewing) + ")"}
        </a>
      </nav>
      <select
        className="queue-mode"
        aria-label="Danh sách hồ sơ"
        value={filters.status}
        onChange={(e) => {
          const status = e.target.value;
          location.assign(destination(status ? "xet-duyet" : "ho-so", status));
        }}
      >
        {views.map(([label, state, key]) => (
          <option key={key} value={state}>
            {label} {result && "(" + result.counts[key] + ")"}
          </option>
        ))}
        <option value="pending">Xét duyệt - Đã nhận và đang xét</option>
        <option value="APPROVED">Đạt</option>
        <option value="REJECTED">Không đạt</option>
      </select>
      <div className="queue-filters">
        <label>
          Tìm sinh viên hoặc hồ sơ
          <input
            type="search"
            placeholder="MSSV, họ tên, email, mã đơn"
            value={filters.q}
            onChange={(e) => change({ q: e.target.value })}
          />
        </label>
        <label>
          Học bổng
          <select
            value={filters.scholarship}
            onChange={(e) => change({ scholarship: e.target.value })}
          >
            <option value="">Tất cả học bổng</option>
            {programs
              .filter((r) => !filters.year || filters.year === r.year)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} - {r.year}
                </option>
              ))}
          </select>
        </label>
        <label>
          Ngày nộp
          <select
            value={filters.order}
            onChange={(e) => change({ order: e.target.value })}
          >
            <option value="newest">Mới nhất trước</option>
            <option value="oldest">Cũ nhất trước</option>
          </select>
        </label>
        <button
          className="secondary"
          aria-expanded={expanded}
          aria-controls="extra-options"
          onClick={() => expand(!expanded)}
        >
          Bộ lọc {expanded ? "−" : "+"}
        </button>
      </div>
      <div id="extra-options" hidden={!expanded}>
        <label>
          Năm học
          <select
            value={filters.year}
            onChange={(e) => change({ year: e.target.value, scholarship: "" })}
          >
            <option value="">Tất cả năm học</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          Lớp
          <input
            placeholder="Lọc lớp"
            value={filters.class}
            onChange={(e) => change({ class: e.target.value })}
          />
        </label>
        <label>
          Trạng thái
          <select
            disabled={publication}
            value={filters.status}
            onChange={(e) => change({ status: e.target.value })}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="unpublished">Chờ công bố</option>
            <option value="pending">Đã nhận và đang xét</option>
            <option value="decided">Đã xét</option>
            {Object.entries(statuses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>

        <label>
          Thời gian
          <select
            value={filters.recent}
            onChange={(e) => change({ recent: e.target.value })}
          >
            <option value="">Tất cả ngày nộp</option>
            <option value="7">7 ngày gần đây</option>
          </select>
        </label>
      </div>
      <Notice tone="error" text={options.error} />
      {full &&
        review &&
        (filters.scholarship ? (
          <PublishResults
            key={filters.scholarship + "-" + revision}
            id={filters.scholarship}
            refresh={() => {
              select([]);
              setFilters((f) => ({ ...f }));
              message("Đã công bố kết quả.");
            }}
          />
        ) : (
          <p>
            Để <b>công bố kết quả</b>, chọn một học bổng trong bộ lọc.{" "}
          </p>
        ))}
      <div className="fit-heading">
        <b role="status">
          {result
            ? result.total.toLocaleString("vi-VN") +
              " hồ sơ" +
              (filters.status === "pending"
                ? " chờ xử lý (đã nhận và đang xét)"
                : "")
            : ""}
        </b>
        <div className="actions">
          <label>
            Hiển thị{" "}
            <select
              aria-label="Hồ sơ mỗi trang"
              value={filters.size}
              onChange={(e) => change({ size: e.target.value })}
            >
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} hồ sơ/trang
                </option>
              ))}
            </select>
          </label>
          <button className="secondary" onClick={() => change(empty)}>
            Đặt lại bộ lọc
          </button>
        </div>
      </div>
      {full && filters.scholarship && (
        <div className="actions">
          <span>Toàn bộ đơn của học bổng đã chọn</span>
          <a
            href={"/api/admin/scholarships/" + filters.scholarship + "/export"}
          >
            Xuất Excel toàn bộ học bổng
          </a>
          <a
            href={
              "/api/admin/scholarships/" + filters.scholarship + "/files.zip"
            }
          >
            Tải ZIP minh chứng
          </a>
        </div>
      )}
      <Notice tone={tone} text={msg} />
      {!result ? (
        <Wait error={error} />
      ) : !rows.length ? (
        <p className="panel">Không có hồ sơ phù hợp.</p>
      ) : (
        <>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {review && (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Chọn cả trang"
                        checked={all}
                        onChange={() =>
                          choose(all ? [] : rows.map((r) => r.id))
                        }
                      />
                    </th>
                  )}
                  <th>STT</th>
                  <th>Sinh viên</th>
                  <th>MSSV</th>
                  <th>Lớp</th>
                  <th>GPA</th>
                  <th>Học bổng</th>
                  <th>Ngày nộp</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    {review && (
                      <td>
                        <input
                          aria-label={"Chọn " + r.code}
                          type="checkbox"
                          checked={ids.includes(r.id)}
                          onChange={() =>
                            choose(
                              ids.includes(r.id)
                                ? ids.filter((i) => i !== r.id)
                                : [...ids, r.id],
                            )
                          }
                        />
                      </td>
                    )}
                    <td className="serial">
                      {(result.page - 1) * result.size + i + 1}
                    </td>
                    <td className="student-name">
                      <b>{r.full_name}</b>
                      <small>{r.code}</small>
                      {r.conflict && (
                        <small className="fit-status REJECTED">
                          MSSV dùng nhiều email
                        </small>
                      )}
                    </td>
                    <td data-label="MSSV">{r.student_id}</td>
                    <td data-label="Lớp">{r.class_name || "—"}</td>
                    <td data-label="GPA">{r.gpa ?? "—"}</td>
                    <td className="program-cell">
                      {r.title}
                      <small>{r.year}</small>
                    </td>
                    <td>
                      {date(r.created_at)}
                      <small>{clock(r.created_at)}</small>
                    </td>
                    <td>
                      <ResultStatus row={r} />
                    </td>
                    <td>
                      <button
                        className="secondary"
                        onClick={() =>
                          open({
                            ids: rows.map((x) => x.id),
                            index: i,
                            page: result.page,
                            total: result.total,
                            size: result.size,
                            query: new URLSearchParams(filters).toString(),
                          })
                        }
                      >
                        {review && ["RECEIVED", "REVIEWING"].includes(r.status)
                          ? "Xét duyệt"
                          : "Xem hồ sơ"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="queue-pager">
            <span>
              {(result.page - 1) * result.size + 1}–
              {(result.page - 1) * result.size + rows.length} trong{" "}
              {result.total} hồ sơ
            </span>
            {result.pages > 1 && (
              <>
                <button
                  className="secondary"
                  disabled={result.page <= 1}
                  onClick={() => change({ page: String(result.page - 1) })}
                >
                  Trang trước
                </button>
                {Array.from(
                  new Set([
                    1,
                    result.page - 1,
                    result.page,
                    result.page + 1,
                    result.pages,
                  ]),
                )
                  .filter((n) => n > 0 && n <= result.pages)
                  .sort((a, b) => a - b)
                  .map((n, i, list) => (
                    <span key={n}>
                      {i > 0 && n - list[i - 1] > 1 ? " … " : ""}
                      <button
                        className={n === result.page ? "" : "secondary"}
                        aria-current={n === result.page ? "page" : undefined}
                        onClick={() => change({ page: String(n) })}
                      >
                        {n}
                      </button>
                    </span>
                  ))}
                <button
                  className="secondary"
                  disabled={result.page >= result.pages}
                  onClick={() => change({ page: String(result.page + 1) })}
                >
                  Trang sau
                </button>
              </>
            )}
          </div>
          {review && ids.length > 0 && (
            <section className="panel">
              <h2>Cập nhật {ids.length} đơn đã chọn</h2>
              <StatusForm batch v={draft} set={edit} />
              <Input
                id="batch-note"
                k="note_internal"
                label="Ghi chú nội bộ"
                type="textarea"
                v={draft}
                set={edit}
              />
              <button disabled={busy || !draft.status} onClick={save}>
                Cập nhật hàng loạt
              </button>{" "}
              <button className="secondary" onClick={() => select([])}>
                Bỏ chọn
              </button>
            </section>
          )}
        </>
      )}
    </div>
  );
}
