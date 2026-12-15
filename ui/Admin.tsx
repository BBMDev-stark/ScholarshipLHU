"use client";
import { useFeedback } from "./common";
import {
  useConfirm,
  ConfirmationProvider,
  batchQuestion,
} from "./Confirmation";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  amount,
  date,
  fields,
  groups,
  phase,
  Row,
  statuses,
  time,
} from "@/lib/shared";
import { api, Input, names, Notice, useData, Wait } from "./common";
import { AdminShell, Dashboard } from "./AdminDashboard";
import { One, ReviewDialog, StatusForm, type ReviewSet } from "./Review";
import { ApplicationQueue } from "./ApplicationQueue";
import Editor from "./Editor";
import Controls from "./Controls";
import { ResourceEditor } from "./Explore";
function Login() {
  const [v, set] = useState<Row>({}),
    [msg, M, tone] = useFeedback();
  return (
    <main className="fit-signin">
      <div className="fit-campus">
        <img
          src="/lhu-graduation.jpg"
          alt="Lễ tốt nghiệp Trường Đại học Lạc Hồng"
        />
        <div>
          <strong>Trường Đại học Lạc Hồng</strong>
          <span>Khoa Công nghệ thông tin</span>
        </div>
      </div>
      <div className="fit-access">
        <span className="eyebrow">KHU VỰC CÁN BỘ</span>
        <h1>Đăng nhập quản trị</h1>
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("admin/auth/login", "POST", v);
              location.assign("/admin");
            } catch (e: any) {
              M(e.message, "error");
            }
          }}
        >
          <Input
            label="Email quản trị"
            k="email"
            type="email"
            autoComplete="username"
            required
            v={v}
            set={set}
          />
          <Input
            label="Mật khẩu"
            k="password"
            type="password"
            autoComplete="current-password"
            required
            v={v}
            set={set}
          />
          <Notice tone={tone} text={msg} />
          <button>Đăng nhập</button>
        </form>
      </div>
    </main>
  );
}
function Scholarships({ meta }: { meta: Row }) {
  const params = useSearchParams();
  const { data, error } = useData("admin/scholarships"),
    [q, Q] = useState(""),
    [cat, C] = useState(""),
    [pub, P] = useState(params.get("open") === "1" ? "Đang mở" : ""),
    [year, Y] = useState(params.get("year") || "");
  const matches = data?.filter(
    (s: Row) =>
      (!s.archived_demo || pub === "HIDDEN") &&
      s.title.toLowerCase().includes(q.trim().toLowerCase()) &&
      (!cat || s.category === cat) &&
      (!pub ||
        s.publication === pub ||
        (s.publication === "PUBLISHED" && phase(s) === pub)) &&
      s.year.includes(year.trim()),
  );
  return (
    <>
      <div className="sectionhead">
        <h1>Quản lý học bổng</h1>
        <Link className="btn" href="/admin/hoc-bong/tao-moi">
          + Tạo học bổng
        </Link>
      </div>
      <div className="filters fit-search">
        <input
          placeholder="Tìm tên học bổng"
          aria-label="Tên học bổng"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select aria-label="Nhóm" onChange={(e) => C(e.target.value)}>
          <option value="">Tất cả nhóm</option>
          {names(meta, "category").map((c: Row) => (
            <option value={c.code} key={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={pub}
          aria-label="Hiển thị"
          onChange={(e) => P(e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          <option value="PUBLISHED">Công khai</option>
          <option value="HIDDEN">Ẩn</option>
          <option value="DRAFT">Nháp</option>
          {["Đang mở", "Sắp mở", "Đã đóng", "Tra cứu"].map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
        <input
          value={year}
          aria-label="Năm học"
          placeholder="Năm học"
          onChange={(e) => Y(e.target.value)}
        />
      </div>
      {matches?.length === 0 ? (
        <p role="status">Không tìm thấy học bổng phù hợp.</p>
      ) : data ? (
        matches.map((s: Row) => (
          <div className="listrow fit-program" key={s.id}>
            <div className="program-name">
              {s.cover && <img src={s.cover} alt="" width="84" height="54" />}
              <small>
                {s.year} -{" "}
                {s.publication === "DRAFT"
                  ? "Nháp"
                  : s.publication === "HIDDEN"
                    ? "Ẩn"
                    : phase(s)}
              </small>
              <h3>{s.title}</h3>
            </div>
            <div className="fit-value">
              {amount(s)}
              {s.quota > 0 && <small>{s.quota} suất</small>}
            </div>
            <div>
              <small>Hạn nộp</small>
              {s.deadline_at
                ? date(s.deadline_at)
                : s.deadline_label || (s.source ? "Chưa nêu" : "Chưa đặt")}
            </div>
            <div className="actions">
              {s.archived_demo ? (
                <small>Mẫu lưu trữ</small>
              ) : (
                <Link href={"/admin/hoc-bong/" + s.id}>Chỉnh sửa</Link>
              )}
              {!s.archived_demo && (
                <Link href={"/admin/hoc-bong/" + s.id + "/don"}>Xem đơn →</Link>
              )}
            </div>
          </div>
        ))
      ) : (
        <Wait error={error} />
      )}
    </>
  );
}
function Apps({ id, full }: { id: string; full: boolean }) {
  const ask = useConfirm();
  const { data, error, reload } = useData(
      "admin/scholarships/" + id + "/applications",
    ),
    [q, Q] = useState(""),
    [cls, C] = useState(""),
    [status, S] = useState(""),
    [ids, I] = useState<number[]>([]),
    [v, V] = useState<Row>({ status: "REVIEWING", notify: true }),
    [saving, setSaving] = useState(false),
    [msg, M, tone] = useFeedback();
  const filtered = data?.filter(
    (r: Row) =>
      (r.student_id + " " + r.data.full_name)
        .toLowerCase()
        .includes(q.trim().toLowerCase()) &&
      (r.data.class_name || "")
        .toLowerCase()
        .includes(cls.trim().toLowerCase()) &&
      (!status || r.status === status),
  );
  return (
    <>
      <h1>Danh sách hồ sơ</h1>
      {full && (
        <div className="actions">
          <Link
            className="btn"
            href={"/admin/xet-duyet?status=unpublished&scholarship=" + id}
          >
            Công bố kết quả
          </Link>
          <a className="btn" href={"/api/admin/scholarships/" + id + "/export"}>
            Xuất Excel ↓
          </a>
          <a
            className="btn secondary"
            href={"/api/admin/scholarships/" + id + "/files.zip"}
          >
            Tải minh chứng ZIP ↓
          </a>
        </div>
      )}
      <div className="filters" inert={saving}>
        <input
          placeholder="Tìm MSSV hoặc họ tên"
          onInput={() => I([])}
          onChange={(e) => Q(e.target.value)}
        />
        <input
          placeholder="Lọc lớp"
          onChange={(e) => {
            I([]);
            C(e.target.value);
          }}
        />
        <select
          aria-label="Lọc trạng thái hồ sơ"
          onChange={(e) => {
            I([]);
            S(e.target.value);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {Object.entries(statuses).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {data ? (
        <div className="scroll" inert={saving}>
          <table>
            <thead>
              <tr>
                {[
                  "Chọn",
                  "Mã đơn",
                  "MSSV",
                  "Họ tên",
                  "Lớp",
                  "SĐT",
                  "Email",
                  "GPA",
                  "Ngày nộp",
                  "Trạng thái",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r: Row) => (
                <tr key={r.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Chọn " + r.code}
                      checked={ids.includes(r.id)}
                      onChange={(e) =>
                        I(
                          e.target.checked
                            ? [...ids, r.id]
                            : ids.filter((i) => i !== r.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <Link href={"/admin/don/" + r.id}>{r.code}</Link>
                  </td>
                  <td>{r.student_id}</td>
                  <td>
                    {r.data.full_name}
                    {r.conflict && <small> - MSSV dùng nhiều email</small>}
                  </td>
                  {[
                    r.data.class_name,
                    r.data.phone,
                    r.email,
                    r.data.gpa,
                    date(r.created_at),
                    statuses[r.status],
                  ].map((t, i) => (
                    <td key={i}>{t}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <p role="status">
              {data.length
                ? "Không tìm thấy hồ sơ phù hợp."
                : "Chưa có đơn đăng ký."}
            </p>
          )}
        </div>
      ) : (
        <Wait error={error} />
      )}
      <div className="panel" inert={saving} aria-busy={saving}>
        <h3>Cập nhật {ids.length} đơn đã chọn</h3>
        <StatusForm v={v} set={V} />
        <Input
          k="note_internal"
          label="Ghi chú nội bộ cho các đơn đã chọn"
          type="textarea"
          v={v}
          set={V}
        />
        <button
          disabled={!ids.length || saving || !v.status}
          onClick={async () => {
            if (saving || !(await ask(batchQuestion(ids.length, v)))) return;
            setSaving(true);
            M("");
            try {
              await api("admin/applications/bulk-status", "PATCH", {
                ...v,
                ids,
                versions: Object.fromEntries(
                  filtered
                    .filter((item: Row) => ids.includes(item.id))
                    .map((item: Row) => [item.id, item.updated_at]),
                ),
              });
              I([]);
              V({ status: "REVIEWING", notify: true });
              reload();
              window.dispatchEvent(new Event("fit-review"));
              M("Đã cập nhật trạng thái.");
            } catch (e: any) {
              M(e.message, "error");
            } finally {
              setSaving(false);
            }
          }}
        >
          Cập nhật hàng loạt
        </button>
        <Notice tone={tone} text={msg} />
      </div>
    </>
  );
}
export default function Admin({
  path: p,
  meta,
}: {
  path: string[];
  meta: Row;
}) {
  const [selected, open] = useState<ReviewSet | null>(null);
  const a = meta.actor;
  if (!a) return <Login />;
  const full = a.role === "ADMIN";
  return (
    <ConfirmationProvider>
      <AdminShell path={p} meta={meta}>
        {!p[0] || p[0] === "login" ? (
          <Dashboard full={full} open={open} />
        ) : p[0] === "ho-so" || p[0] === "xet-duyet" ? (
          <ApplicationQueue
            key={p[0]}
            review={p[0] === "xet-duyet"}
            full={full}
            open={open}
          />
        ) : p[0] === "hoc-bong" && !p[1] ? (
          <Scholarships meta={meta} />
        ) : p[0] === "hoc-bong" && p[2] === "don" ? (
          <Apps id={p[1]} full={full} />
        ) : p[0] === "hoc-bong" ? (
          <Editor id={p[1] === "tao-moi" ? "" : p[1]} meta={meta} />
        ) : p[0] === "tai-nguyen" ? (
          <ResourceEditor meta={meta} />
        ) : p[0] === "don" ? (
          <One admin={full} id={p[1]} />
        ) : full ? (
          <Controls tab={p[0]} />
        ) : (
          <p>Bạn không có quyền truy cập.</p>
        )}
        {selected !== null && (
          <ReviewDialog
            admin={full}
            selection={selected}
            close={() => open(null)}
          />
        )}
      </AdminShell>
    </ConfirmationProvider>
  );
}
