"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { Row, statuses } from "@/lib/shared";

type Question = {
  title: string;
  description: string;
  accept: string;
  cancel?: string;
  danger?: boolean;
  facts?: [string, string | number][];
};
type Ask = (question: Question) => Promise<boolean>;
const Context = createContext<Ask | null>(null);
export function useConfirm() {
  const ask = useContext(Context);
  if (!ask) throw new Error("Thiếu ConfirmationProvider");
  return ask;
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<((ok: boolean) => void) | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const ask: Ask = (q) =>
    new Promise((resolve) => {
      if (pending.current) {
        resolve(false);
        return;
      }
      pending.current = resolve;
      setQuestion(q);
    });
  function finish(ok: boolean) {
    const resolve = pending.current;
    pending.current = null;
    dialog.current?.close();
    setQuestion(null);
    resolve?.(ok);
  }
  useEffect(() => {
    if (question) dialog.current?.showModal();
  }, [question]);
  useEffect(() => {
    setQuestion(null);
    return () => {
      pending.current?.(false);
      pending.current = null;
    };
  }, [path]);
  return (
    <Context.Provider value={ask}>
      {children}
      {question && (
        <dialog
          className="fit-confirm"
          ref={dialog}
          role="alertdialog"
          aria-labelledby="confirm-title"
          aria-describedby="confirm-description"
          onCancel={(e) => {
            e.preventDefault();
            finish(false);
          }}
        >
          <div className="confirm-body">
            <h2 id="confirm-title">{question.title}</h2>
            <p id="confirm-description">{question.description}</p>
            {question.facts?.length ? (
              <dl>
                {question.facts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
          <div className="confirm-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => finish(false)}
            >
              {question.cancel || "Hủy"}
            </button>
            <button
              type="button"
              className={question.danger ? "confirm-danger" : ""}
              onClick={() => finish(true)}
            >
              {question.accept}
            </button>
          </div>
        </dialog>
      )}
    </Context.Provider>
  );
}

export function batchQuestion(count: number, draft: Row): Question {
  const final = ["APPROVED", "REJECTED"].includes(draft.status);
  return {
    title: "Cập nhật " + count + " hồ sơ?",
    description:
      "Các hồ sơ đã chọn sẽ dùng chung trạng thái và ghi chú." +
      (final
        ? " Sinh viên chỉ thấy kết quả sau khi công bố."
        : draft.status === "NEED_MORE"
          ? " Sinh viên sẽ thấy yêu cầu bổ sung ngay khi lưu."
          : ""),
    facts: [
      ["Trạng thái mới", statuses[draft.status]],
      ...(draft.note_to_student
        ? [["Ghi chú gửi sinh viên", draft.note_to_student] as [string, string]]
        : []),
      ...(draft.note_internal
        ? [["Ghi chú nội bộ", draft.note_internal] as [string, string]]
        : []),
    ],
    accept: "Cập nhật " + count + " hồ sơ",
  };
}
