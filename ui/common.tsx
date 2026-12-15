"use client";
import { useEffect, useState } from "react";
import { Row } from "@/lib/shared";
export async function api(url: string, method = "GET", data?: any) {
  const file = data instanceof FormData;
  const r = await fetch("/api/" + url, {
    method,
    cache: "no-store",
    headers: data && !file ? { "Content-Type": "application/json" } : undefined,
    body: data ? (file ? data : JSON.stringify(data)) : undefined,
  });
  const v = await r.json();
  if (!r.ok) throw Error(v.error?.message || "Không thể tải dữ liệu");
  return v;
}
export function useData(url: string, initial?: Row) {
  const [data, set] = useState<any>(initial ?? null),
    [error, err] = useState(""),
    [rev, refresh] = useState(0);
  useEffect(() => {
    if (initial && !rev) return;
    let alive = true;
    set(null);
    err("");
    api(url)
      .then((v) => alive && set(v))
      .catch((e) => alive && err(e.message));
    return () => {
      alive = false;
    };
  }, [url, rev, initial]);
  return { data: initial && !rev ? initial : data, error, reload: () => refresh((x) => x + 1) };
}
export function Wait({ error }: { error?: string }) {
  if (!error) return (
    <div className="fit-progress" role="status" aria-label="Đang tải nội dung">
      <span aria-hidden="true" />
    </div>
  );
  return (
    <p
      role="alert"
      data-tone="error"
      className="notice fit-feedback"
    >
      {error}
    </p>
  );
}
export function Input({ label, k, v, set, options, ...props }: any) {
  const id = props.id || k;
  return (
    <label className="field" htmlFor={id}>
      <span>
        {label}
        {props.required ? " *" : ""}
      </span>
      {options ? (
        <select
          {...props}
          id={id}
          value={v[k] ?? ""}
          onChange={(e) => set({ ...v, [k]: e.target.value })}
        >
          <option value="">Chọn {label.toLowerCase()}</option>
          {options.map((o: any) => (
            <option key={o.value ?? o} value={o.value ?? o}>
              {o.label ?? o}
            </option>
          ))}
        </select>
      ) : props.type === "textarea" ? (
        <textarea
          {...props}
          id={id}
          value={v[k] ?? ""}
          onChange={(e) => set({ ...v, [k]: e.target.value })}
        />
      ) : (
        <input
          {...props}
          id={id}
          value={v[k] ?? ""}
          onChange={(e) => set({ ...v, [k]: e.target.value })}
        />
      )}
    </label>
  );
}
type Tone = "success" | "error" | "info";
export function useFeedback() {
  const [state, set] = useState<{ text: string; tone: Tone }>({
    text: "",
    tone: "info",
  });
  return [
    state.text,
    (text: string, tone: Tone = "success") => set({ text, tone }),
    state.tone,
  ] as const;
}
export function Notice({
  text,
  tone = "success",
}: {
  text: string;
  tone?: Tone;
}) {
  return text ? (
    <p
      className="notice fit-feedback"
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
    >
      {text}
    </p>
  ) : null;
}
export const names = (meta: Row, kind: string) =>
  (meta.catalogs || []).filter((c: Row) => c.kind === kind);
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const d: Record<string, string> = {
    bell: "M5 10a7 7 0 1 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0M12 2v1",
    spark: "M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 2v6M16 5h6",
    check: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7",
    users:
      "M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6",
    settings:
      "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
    logout: "M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5",
    download: "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
    close: "M5 5l14 14M19 5 5 19",
    layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
    panel: "M3 4h18v16H3zM9 4v16",
    plus: "M12 4v16M4 12h16",
    search: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    arrow: "M4 12h15m-6-6 6 6-6 6",
    book: "M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1z M12 6v14",
    calendar: "M4 6h16v15H4z M7 3v5m10-5v5M4 11h16",
    award: "M12 2l3 5 5 1-3 5 1 6-6-3-6 3 1-6-3-5 5-1z",
    globe:
      "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20 M12 2q-9 10 0 20 9-10 0-20",
    heart: "M12 20 3 11C-1 4 7 0 12 7c5-7 13-3 9 4z",
    cap: "M2 9l10-5 10 5-10 5z M6 12v5q6 5 12 0v-5",
    clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 5v7l4 2",
    user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21q1-12 8-7 7-5 8 7",
    menu: "M3 6h18M3 12h18M3 18h18",
    file: "M5 2h9l5 5v15H5z M14 2v6h5 M8 13h8m-8 4h6",
    grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  };
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d[name] || d.book} />
    </svg>
  );
}
