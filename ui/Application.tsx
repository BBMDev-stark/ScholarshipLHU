"use client";
import { useFeedback } from "./common";
import { FormEvent, useEffect, useState } from "react";
import { Evidence } from "./ScholarshipBody";
import Script from "next/script";
import { fields, phase, Row } from "@/lib/shared";
import { api, Input, names, Notice, useData, Wait } from "./common";
export default function Application({
  slug,
  token,
  meta,
}: {
  slug?: string;
  token?: string;
  meta: Row;
}) {
  const { data, error } = useData(
    token ? "applications/edit/" + token : "scholarships/" + slug,
  );
  if (!data) return <Wait error={error} />;
  if (!token && phase(data) !== "Đang mở")
    return <Wait error="Học bổng hiện chưa nhận đăng ký hoặc đã đóng." />;
  if (!token && data.full) return <Wait error="Đã đủ số lượng hồ sơ." />;
  return (
    <Form
      s={token ? data.s : data}
      previous={token ? data : null}
      meta={meta}
      token={token}
    />
  );
}
function Form({
  s,
  previous,
  meta,
  token,
}: {
  s: Row;
  previous: Row | null;
  meta: Row;
  token?: string;
}) {
  const key = "fit-draft-" + s.id,
    [v, set] = useState<Row>(
      previous?.data || { faculty: "Công nghệ thông tin", answers: {} },
    ),
    [step, S] = useState(previous?.status === "NEED_MORE" ? 2 : 0),
    [loaded, L] = useState(false),
    [msg, M, tone] = useFeedback(),
    [busy, B] = useState(false),
    [fs, F] = useState<Record<string, File[]>>({});
  const supplement = previous?.status === "NEED_MORE";
  const [saved, markSaved] = useState(false);
  useEffect(() => {
    if (loaded && window.scrollY > 0)
      document
        .getElementById("application-steps")
        ?.scrollIntoView({ block: "start" });
  }, [step, loaded]);
  useEffect(() => {
    markSaved(
      !!token && new URLSearchParams(location.search).get("saved") === "1",
    );
    try {
      if (!token) {
        const draft = sessionStorage.getItem(key);
        if (draft) set({ ...JSON.parse(draft), consent: false });
      }
    } catch {
      // A stale or disabled browser store must not prevent applying.
    } finally {
      L(true);
    }
  }, [key, token]);
  useEffect(() => {
    if (loaded && !token) {
      try {
        sessionStorage.setItem(key, JSON.stringify({ ...v, consent: false }));
      } catch {
        /* Storage may be disabled on shared devices. */
      }
    }
  }, [v, key, loaded, token]);
  const cfg = s.form_config || {};
  if (!loaded) return <Wait />;
  const input = (k: string, props: Row = {}) => (
    <Input
      key={k}
      label={fields[k]}
      k={k}
      v={v}
      set={(next: Row) =>
        set(
          k === "major" && s.fit_intake
            ? { ...next, answers: { ...next.answers, fit_track: "" } }
            : next,
        )
      }
      {...props}
    />
  );
  function file(k: string, label: string, required: boolean) {
    return (
      <div key={k} className="upload-field">
        <label className="field">
          <span>
            {label}
            {required ? " *" : ""}
          </span>
          <input
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (
                files.some(
                  (f) =>
                    !f.size ||
                    f.size > 5 * 1024 * 1024 ||
                    !/[.](pdf|jpe?g|png)$/i.test(f.name),
                )
              ) {
                e.target.value = "";
                F({ ...fs, [k]: [] });
                M(
                  "Hãy chọn tệp PDF, JPG hoặc PNG có dữ liệu và không quá 5 MB mỗi tệp.","error",
                );
                return;
              }
              M("");
              F({ ...fs, [k]: files });
            }}
          />
          <small>
            {fs[k]?.map((f) => f.name).join(", ") ||
              "PDF, JPG, PNG - tối đa 5 MB/tệp"}
          </small>
        </label>
        {!!fs[k]?.length && (
          <button
            type="button"
            className="ghost"
            onClick={(e) => {
              const input =
                e.currentTarget.parentElement?.querySelector("input");
              if (input) input.value = "";
              F({ ...fs, [k]: [] });
            }}
          >
            Bỏ tệp đã chọn
          </button>
        )}
      </div>
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    M("");
    if (step < 2) {
      S(step + 1);
      return;
    }
    B(true);
    try {
      const form = new FormData();
      form.set("data", JSON.stringify(v));
      const capt = document.querySelector<HTMLInputElement>(
        '[name="cf-turnstile-response"]',
      );
      if (capt) form.set("captcha", capt.value);
      Object.entries(fs).forEach(([k, list]) =>
        list.forEach((f) => form.append(k, f)),
      );
      const r = await api(
        token
          ? "applications/edit/" + token
          : "scholarships/" + s.id + "/applications",
        token ? "PUT" : "POST",
        form,
      );
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Submission is already committed. */
      }
      if (token) {
        if (supplement) {
          location.assign("/tra-cuu?updated=1");
          return;
        }
        location.replace(location.pathname + "?saved=1");
      } else
        location.assign(
          "/dang-ky-thanh-cong?code=" + encodeURIComponent(r.code),
        );
    } catch (e: any) {
      M(e.message,"error");
      if (!token && meta.siteKey)
        (window as any).turnstile?.reset("#fit-captcha");
    } finally {
      B(false);
    }
  }
  return (
    <main className="narrow">
      <span className="eyebrow">
        {token ? "CẬP NHẬT HỒ SƠ" : "ĐĂNG KÝ HỌC BỔNG"}
      </span>
      <h1>{s.title}</h1>
      {s.registration && <p>{s.registration}</p>}
      {!token && (
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>
            Xem hồ sơ và minh chứng cần chuẩn bị
          </summary>
          <Evidence s={s} />
        </details>
      )}
      {saved && (
        <p role="status" className="notice">
          Đã cập nhật hồ sơ {previous?.code}.
        </p>
      )}
      <div className="steps" id="application-steps">
        {["Cá nhân", "Học tập", "Xác nhận"].map((l, i) => (
          <span
            className={i <= step ? "done" : ""}
            key={l}
            aria-current={step === i ? "step" : undefined}
          >
            <b>{i < step ? "✓" : i + 1}</b> {l}
          </span>
        ))}
      </div>
      <form className="panel" onSubmit={submit}>
        <h2>
          {
            [
              "Thông tin cá nhân",
              "Thông tin học tập và hoàn cảnh",
              "Minh chứng và xác nhận",
            ][step]
          }
        </h2>
        {step === 0 && (
          <div className="formgrid">
            {input("student_id", {
              required: true,
              pattern: "[0-9]{9}",
              readOnly: !!token,
            })}
            {input("full_name", {
              required: true,
              minLength: 2,
              maxLength: 100,
            })}
            {input("dob", { type: "date" })}
            {input("gender", { options: ["Nam", "Nữ", "Khác"] })}
            {input("phone", {
              required: true,
              type: "tel",
              pattern: "0[35789][0-9]{8}",
            })}
            {input("email", {
              type: "email",
              required: true,
              readOnly: !!token,
            })}
          </div>
        )}
        {step === 1 && (
          <>
            <div className="formgrid">
              {input("class_name", { required: true, maxLength:20, list: "classes" })}
              <datalist id="classes">
                {names(meta, "class").map((c: Row) => (
                  <option key={c.code}>{c.name}</option>
                ))}
              </datalist>
              {input("faculty", {
                required: true,
                options: ["Công nghệ thông tin"],
              })}
              {["major", "cohort"].map((k) =>
                input(k, {
                  required: true,
                  options: Array.from(
                    new Set([
                      ...names(meta, k)
                        .map((c: Row) => c.name)
                        .filter(
                          (name: string) =>
                            !s[k + "s"]?.length || s[k + "s"].includes(name),
                        ),
                      ...(previous?.data[k] ? [previous.data[k]] : []),
                    ]),
                  ),
                }),
              )}
              {["gpa", "conduct_score", "circumstance"]
                .filter((k) => cfg[k]?.show)
                .map((k) =>
                  input(k, {
                    type: k === "circumstance" ? "textarea" : "number",
                    required: cfg[k].required,
                    min: cfg[k].min || 0,
                    max: k === "gpa" ? 4 : 100,
                    step: k === "gpa" ? 0.01 : 1,
                    maxLength: 2000,
                  }),
                )}
            </div>
            {(s.questions || [])
              .filter((q: Row) => q.type !== "FILE")
              .map((q: Row) =>
                q.type === "MULTI" ? (
                  <label key={q.id} className="field">
                    {q.label}
                    <select
                      multiple
                      required={q.required}
                      value={v.answers?.[q.id] || []}
                      onChange={(e) =>
                        set({
                          ...v,
                          answers: {
                            ...v.answers,
                            [q.id]: Array.from(
                              e.target.selectedOptions,
                              (o) => o.value,
                            ),
                          },
                        })
                      }
                    >
                      {q.options.map((o: string) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <Input
                    key={q.id}
                    k={q.id}
                    v={v.answers || {}}
                    set={(answers: Row) => set({ ...v, answers })}
                    label={q.label}
                    required={q.required}
                    type={q.type === "TEXTAREA" ? "textarea" : "text"}
                    options={
                      q.type === "SELECT"
                        ? q.options.filter(
                            (o: string) =>
                              !q.tracks ||
                              !v.major ||
                              q.tracks[o]?.includes(v.major),
                          )
                        : undefined
                    }
                  />
                ),
              )}
          </>
        )}
        {step === 2 && (
          <>
            {previous?.note && <p className="notice">{previous.note}</p>}
            {previous?.files?.map((f: Row) => (
              <div key={f.id} className="listrow">
                <span>Đã nộp - {f.name}</span>
                {!supplement && (
                  <label>
                    <input
                      type="checkbox"
                      checked={v.remove_files?.includes(f.id) || false}
                      onChange={(e) => {
                        const selected: number[] = v.remove_files || [];
                        set({
                          ...v,
                          remove_files: e.target.checked
                            ? [...selected, f.id]
                            : selected.filter((id) => id !== f.id),
                        });
                      }}
                    />{" "}
                    Gỡ khi lưu
                  </label>
                )}
              </div>
            ))}
            {cfg.files?.show && !supplement && (
              <p>
                {cfg.files.hint} Tối đa {cfg.files.max_files || 5} tệp minh
                chứng.
              </p>
            )}
            {(cfg.files?.show || supplement) &&
              file(
                "files",
                supplement ? "Minh chứng bổ sung" : "File minh chứng",
                supplement || cfg.files?.required,
              )}
            {(s.questions || [])
              .filter((q: Row) => q.type === "FILE")
              .map((q: Row) => file(q.id, q.label, q.required))}
            <p className="summary">
              <b>{v.full_name}</b>
              <br />
              {v.student_id} - {v.email}
              <br />
              {v.class_name} - {v.major}
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={!!v.consent}
                required
                onChange={(e) => set({ ...v, consent: e.target.checked })}
              />
              Tôi đồng ý để Khoa xử lý thông tin cá nhân và minh chứng nhằm tiếp
              nhận, xét duyệt và thông báo kết quả học bổng.
            </label>
            {!token && meta.siteKey && (
              <>
                <Script
                  src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
                  onReady={() => {
                    (window as any).turnstile?.render("#fit-captcha", {
                      sitekey: meta.siteKey,
                    });
                  }}
                />
                <div id="fit-captcha" />
              </>
            )}
          </>
        )}
        <Notice tone={tone} text={msg} />
        {msg.includes("đã đăng ký") && (
          <a href="/tra-cuu">Tra cứu đơn đã nộp →</a>
        )}
        <div className="actions">
          {step > 0 && !supplement && (
            <button
              className="secondary"
              type="button"
              onClick={() => S(step - 1)}
            >
              Quay lại
            </button>
          )}
          <button disabled={busy}>
            {busy
              ? "Đang lưu…"
              : step < 2
                ? "Tiếp tục →"
                : token
                  ? "Lưu cập nhật"
                  : "Nộp hồ sơ"}
          </button>
        </div>
      </form>
    </main>
  );
}
