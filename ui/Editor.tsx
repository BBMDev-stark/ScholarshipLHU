"use client";
import { useFeedback } from "./common";
import {useConfirm} from "./Confirmation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { amount, fields, Row } from "@/lib/shared";
import { api, Input, names, Notice, useData, Wait } from "./common";
import { ScholarshipBody } from "./ScholarshipBody";
import { NoticeReader } from "./Explore";
const local = (s: string) => {
  const d = new Date(s);
  return new Date(+d + 7 * 3600000).toISOString().slice(0, 16);
};
export default function Editor({ id, meta }: { id: string; meta: Row }) {
  const ask=useConfirm();
  const [v, V] = useState<Row>({
      title: "",
      category: "NOI_BO",
      year: "2026-2027",
      publication: "DRAFT",
      cycle: "HANG_NAM",
      form_config: {},
      questions: [],
      cohorts: [],
      majors: [],
    }),
    [msg, M, tone] = useFeedback(),
    [preview, P] = useState(false),
    [busy, B] = useState(false),
    [files, F] = useState<File[]>([]),
    ref = useRef<HTMLDivElement>(null),
    extracted = useRef<Row>({});
  useEffect(() => {
    if (id)
      api("admin/scholarships/" + id)
        .then((s) => {
          for (const k of [
            "open_at",
            "deadline_at",
            "result_at",
            "announced_at",
          ])
            if (s[k]) s[k] = local(s[k]);
          V(s);
        })
        .catch((e) => M(e.message,"error"));
  }, [id]);
  useEffect(() => {
    if (ref.current && v.id) ref.current.innerHTML = v.description || "";
  }, [v.id]);
  const input = (k: string, label: string, props: Row = {}) => (
    <Input key={k} k={k} v={v} set={V} label={label} {...props} />
  );
  async function save(clone = false) {
    if (busy) return;
    B(true);
    M("");
    try {
      const s = { ...v };
      for (const k of ["open_at", "deadline_at", "result_at", "announced_at"])
        if (s[k]) s[k] = new Date(s[k] + "+07:00").toISOString();
      const url =
        "admin/scholarships" + (id ? "/" + id : "") + (clone ? "/clone" : "");
      const bundle = new FormData();
      bundle.set("data", JSON.stringify(s));
      files.forEach((f) => bundle.append("attachments", f));
      const r = await api(url, id && !clone ? "PUT" : "POST", bundle);
      location.assign("/admin/hoc-bong/" + r.id + "?saved=1");
    } catch (e: any) {
      M(e.message,"error");
      B(false);
    }
  }
  useEffect(() => {
    if (v.id && new URLSearchParams(location.search).get("saved") === "1")
      M("Đã lưu học bổng.");
  }, [v.id]);
  function question(i: number, key: string, val: any) {
    V({
      ...v,
      questions: v.questions.map((q: Row, j: number) =>
        j === i ? { ...q, [key]: val } : q,
      ),
    });
  }
  if (id && !v.id) return <Wait error={msg} />;
  return (
    <>
      <span className="eyebrow">QUẢN LÝ HỌC BỔNG</span>
      <h1>{id ? "Chỉnh sửa học bổng" : "Tạo học bổng"}</h1>
      <small>Ngày giờ theo giờ Việt Nam (UTC+7).</small>
      {!id && (
        <NoticeReader
          ai={meta.ai}
          apply={(fields) => {
            const previous = extracted.current;
            extracted.current = fields;
            V((current) => {
              const draft = { ...current };
              for (const [key, value] of Object.entries(previous))
                if (draft[key] === value) draft[key] = "";
              if ("amount_note" in fields) draft.amount_value = "";
              if ("amount_value" in fields) draft.amount_note = "";
              return { ...draft, ...fields, publication: "DRAFT" };
            });
          }}
        />
      )}
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="formgrid">
          <label className="field">Ảnh học bổng - JPG, PNG, WebP đến 400 KB
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
          const file=e.target.files?.[0];if(!file)return;
          if(file.size>409600 || !["image/jpeg","image/png","image/webp"].includes(file.type)){e.target.value="";M("Chọn ảnh JPG, PNG hoặc WebP tối đa 400 KB.","error");return;}
          const reader=new FileReader();
          reader.onload=()=>V((prev:Row)=>({...prev,cover:reader.result}));
          reader.readAsDataURL(file);
        }}/>
        <img src={v.cover||"/lhu-graduation.jpg"} alt="Ảnh trên bảng học bổng" style={{width:"100%",maxHeight:135,objectFit:"contain"}}/>
        </label>
        <div>{input("scope","Phạm vi áp dụng")}{input("registration","Hướng dẫn đăng ký",{type:"textarea"})}
        {v.source && <p><a href={v.source} target="_blank" rel="noreferrer">Nguồn LHU ↗</a> - {v.deadline_label || "Có thể bỏ trống cả hai mốc nếu Khoa chưa ấn định lịch."}</p>}</div>
        {input("title", "Tên học bổng", { required: true })}
          {input("category", "Nhóm", {
            required: true,
            options: names(meta, "category").map((c: Row) => ({
              value: c.code,
              label: c.name,
            })),
          })}
          {input("sponsor", "Đơn vị tài trợ")}
          {input("year", "Năm học", {
            required: true,
            pattern: "[0-9]{4}-[0-9]{4}",
          })}
          {input("amount_value", "Giá trị mỗi suất (VNĐ)", {
            type: "number",
            min: 0,
          })}
          {input("amount_note", "Quyền lợi bằng chữ")}
          {input("quota", "Số suất", { type: "number", min: 1 })}
          {input("max_applications", "Giới hạn hồ sơ", {
            type: "number",
            min: 1,
          })}
        </div>
        <h3>Mô tả</h3>
        <div className="actions">
          {[
            ["bold", "Đậm"],
            ["italic", "Nghiêng"],
            ["insertUnorderedList", "Danh sách"],
          ].map(([c, l]) => (
            <button
              type="button"
              className="secondary"
              key={c}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                ref.current?.focus();
                document.execCommand(c);
                V({ ...v, description: ref.current?.innerHTML || "" });
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div
          className="rich"
          aria-label="Mô tả học bổng"
          role="textbox"
          contentEditable
          suppressContentEditableWarning
          ref={ref}
          onInput={(e) => V({ ...v, description: e.currentTarget.innerHTML })}
        />
        <div className="formgrid">
          {input("eligibility", "Đối tượng và điều kiện", { type: "textarea" })}
          {input("required_docs", "Hồ sơ cần chuẩn bị", { type: "textarea" })}
          {input("open_at", "Mở đăng ký", {
            type: "datetime-local",
            disabled: !!v.deadline_label, required: !v.source,
          })}
          {input("deadline_at", "Hạn nộp", {
            type: "datetime-local",
            disabled: !!v.deadline_label, required: !v.source,
          })}
          {input("review_time", "Thời gian xét")}
          {input("result_at", "Ngày công bố dự kiến", {
            type: "datetime-local",
          })}
          {input("announced_at", "Thời điểm thực tế công bố kết quả", {
            type: "datetime-local",
          })}
          {input("cycle", "Chu kỳ", {
            options: [
              { value: "HANG_NAM", label: "Hằng năm" },
              { value: "HOC_KY", label: "Mỗi học kỳ" },
              { value: "MOT_LAN", label: "Một lần" },
            ],
          })}
          {input("expected_month", "Tháng mở dự kiến", {
            type: "number",
            min: 1,
            max: 12,
          })}
          {input("publication", "Hiển thị", {
            required: true,
            options: [
              { value: "DRAFT", label: "Nháp" },
              { value: "PUBLISHED", label: "Công khai" },
              { value: "HIDDEN", label: "Ẩn" },
            ],
          })}
        </div>
        <label className="check">
          <input
            type="checkbox"
            disabled={!!v.deadline_label} checked={!!v.closed}
            onChange={(e) => V({ ...v, closed: e.target.checked })}
          />
          Đóng nhận đơn sớm
        </label>
        <div className="twocol">
          {[
            ["major", "Ngành áp dụng"],
            ["cohort", "Khóa áp dụng"],
          ].map(([k, l]) => (
            <fieldset key={k}>
              <legend>{l} (bỏ trống = tất cả)</legend>
              {names(meta, k).map((c: Row) => (
                <label className="check" key={c.code}>
                  <input
                    type="checkbox"
                    disabled={k==="major" && !!v.fit_intake} checked={v[k + "s"]?.includes(c.name) || false}
                    onChange={(e) =>
                      V({
                        ...v,
                        [k + "s"]: e.target.checked
                          ? [...(v[k + "s"] || []), c.name]
                          : v[k + "s"].filter((x: string) => x !== c.name),
                      })
                    }
                  />
                  {c.name}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <h2>Cấu hình biểu mẫu</h2>
        {["gpa", "conduct_score", "circumstance", "files"].map((k) => {
          const c = v.form_config?.[k] || {},
            change = (p: Row) =>
              V({
                ...v,
                form_config: { ...v.form_config, [k]: { ...c, ...p } },
              });
          return (
            <div className="listrow" key={k}>
              <b>{fields[k]}</b>
              <div className="actions">
                <label>
                  <input
                    type="checkbox"
                    checked={!!c.show}
                    onChange={(e) => change({ show: e.target.checked })}
                  />{" "}
                  Hiện
                </label>
                <label>
                  <input
                    type="checkbox"
                    disabled={!c.show}
                    checked={!!c.required}
                    onChange={(e) => change({ required: e.target.checked })}
                  />{" "}
                  Bắt buộc
                </label>
                {k === "gpa" && c.show && (
                  <label>
                    GPA từ{" "}
                    <input
                      className="short"
                      type="number"
                      min="0"
                      max="4"
                      step=".01"
                      value={c.min ?? 0}
                      onChange={(e) => change({ min: e.target.value })}
                    />
                  </label>
                )}
                {k === "files" && c.show && (
                  <label>
                    Tối đa{" "}
                    <input
                      className="short"
                      type="number"
                      min="1"
                      max="5"
                      value={c.max_files ?? 5}
                      onChange={(e) => change({ max_files: e.target.value })}
                    />
                  </label>
                )}
              </div>
            </div>
          );
        })}
        {v.form_config?.files?.show && (
          <label className="field">
            Hướng dẫn minh chứng
            <input
              value={v.form_config.files.hint || ""}
              onChange={(e) =>
                V({
                  ...v,
                  form_config: {
                    ...v.form_config,
                    files: { ...v.form_config.files, hint: e.target.value },
                  },
                })
              }
            />
          </label>
        )}
        <h3>Câu hỏi riêng</h3>
        {(v.questions || []).map((q: Row, i: number) => (
          <fieldset key={q.id} disabled={!!q.tracks && !!v.source}>
            <label className="field">
              Nội dung câu hỏi
              <input
                required
                value={q.label}
                onChange={(e) => question(i, "label", e.target.value)}
              />
            </label>
            <label className="field">
              Kiểu câu trả lời
              <select
                value={q.type}
                onChange={(e) => question(i, "type", e.target.value)}
              >
                {Object.entries({
                  TEXT: "Văn bản",
                  TEXTAREA: "Đoạn văn",
                  SELECT: "Chọn một",
                  MULTI: "Chọn nhiều",
                  FILE: "Tải tệp",
                }).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            {["SELECT", "MULTI"].includes(q.type) && (
              <label className="field">
                Các lựa chọn (mỗi dòng một giá trị)
                <textarea
                  required
                  value={(q.options || []).join("\n")}
                  onChange={(e) =>
                    question(i, "options", e.target.value.split("\n"))
                  }
                />
              </label>
            )}
            <label>
              <input
                type="checkbox"
                checked={!!q.required}
                onChange={(e) => question(i, "required", e.target.checked)}
              />{" "}
              Bắt buộc
            </label>{" "}
            <button
              type="button"
              className="secondary"
              onClick={() =>
                V({
                  ...v,
                  questions: v.questions.filter((_: any, j: number) => j !== i),
                })
              }
            >
              Bỏ câu hỏi
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          className="secondary"
          onClick={() =>
            V({
              ...v,
              questions: [
                ...(v.questions || []),
                {
                  id: crypto.randomUUID(),
                  label: "",
                  type: "TEXT",
                  options: [],
                },
              ],
            })
          }
        >
          + Thêm câu hỏi
        </button>
        <label className="field">
          Thông báo, biểu mẫu đính kèm
          <input
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg"
            onChange={(e) => F(Array.from(e.target.files || []))}
          />
        </label>
        {v.attachments?.map((f: Row) => (
          <p key={f.id}>
            <a href={"/api/files/" + f.id}>{f.name}</a>
            <label>
              {" "}
              <input
                type="checkbox"
                checked={v.remove_attachments?.includes(f.id) || false}
                onChange={(e) => {
                  const selected: number[] = v.remove_attachments || [];
                  V({
                    ...v,
                    remove_attachments: e.target.checked
                      ? [...selected, f.id]
                      : selected.filter((id) => id !== f.id),
                  });
                }}
              />{" "}
              Gỡ khi lưu
            </label>
          </p>
        ))}
        <div className="actions">
          <button disabled={busy}>Lưu học bổng</button>
          <button
            type="button"
            className="secondary"
            onClick={() => P(!preview)}
          >
            Xem trước
          </button>
          {id && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => save(true)}
            >
              Nhân bản với năm và ngày đang nhập
            </button>
          )}
          {id && meta.actor.role === "ADMIN" && (
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={async () => {
                if (busy || !(await ask({title:"Xóa học bổng?",description:"Học bổng sẽ bị ẩn khỏi danh sách sinh viên. Dữ liệu vẫn được lưu trong hệ thống.",facts:[["Học bổng",v.title],["Năm học",v.year]],accept:"Xóa học bổng",danger:true}))) return;
                B(true);
                try {
                  await api("admin/scholarships/" + id, "DELETE");
                  location.assign("/admin/hoc-bong");
                } catch (e: any) {
                  B(false);
                  M(e.message,"error");
                }
              }}
            >
              Xóa mềm
            </button>
          )}
        </div>
        <Notice tone={tone} text={msg} />
        {preview && (
          <article className="summary">
            <small>BẢN XEM TRƯỚC</small>
            <h2>{v.title}</h2>
            <p>
              {v.sponsor} - {amount(v)} - {v.quota} suất
            </p>
            <p>{ref.current?.innerText}</p>
            <ScholarshipBody s={{...v,description:""}}/>
            <p>
              {v.year} - {v.review_time} - {v.result_at}
            </p>
            <p>
              {v.majors?.join(", ")} {v.cohorts?.join(", ")}
            </p>
            {Object.entries(v.form_config || {}).map(
              ([k, c]: [string, any]) =>
                c.show && (
                  <p key={k}>
                    {fields[k]}
                    {c.required ? " *" : ""} {c.hint}
                  </p>
                ),
            )}
            <p>
              {v.open_at} → {v.deadline_at}
            </p>
            {(v.questions || []).map((q: Row) => (
              <p key={q.id}>
                {q.label}
                {q.required ? " *" : ""}
              </p>
            ))}
          </article>
        )}
      </form>
    </>
  );
}
