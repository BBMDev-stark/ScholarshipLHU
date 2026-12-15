export const statuses: Record<string, string> = {
  RECEIVED: "Đã nhận",
  REVIEWING: "Đang xét",
  APPROVED: "Đạt",
  REJECTED: "Không đạt",
  NEED_MORE: "Cần bổ sung",
};
export const groups: Record<string, string> = {
  NOI_BO: "Nội bộ",
  KHO_KHAN: "Hoàn cảnh khó khăn",
  THANH_TICH: "Thành tích",
  QUOC_TE: "Quốc tế",
};
export const fields: Record<string, string> = {
  student_id: "Mã số sinh viên",
  full_name: "Họ và tên",
  dob: "Ngày sinh",
  gender: "Giới tính",
  phone: "Số điện thoại",
  email: "Email",
  class_name: "Lớp",
  faculty: "Khoa",
  major: "Ngành",
  cohort: "Khóa",
  gpa: "GPA tích lũy",
  conduct_score: "Điểm rèn luyện",
  circumstance: "Hoàn cảnh gia đình / lý do đăng ký",
  files: "Minh chứng",
};
export type Row = Record<string, any>;
export function phase(s: Row) {
  if (s.fit_intake && !s.deadline_at) return s.closed ? "Đã đóng" : "Đang mở";
  if (s.source && !s.deadline_at)
    return s.deadline_label ? "Đã đóng" : "Tra cứu";
  if (s.closed) return "Đã đóng";
  const now = Date.now();
  return now < +new Date(s.open_at)
    ? "Sắp mở"
    : now > +new Date(s.deadline_at) || s.closed
      ? "Đã đóng"
      : "Đang mở";
}
export const date = (v: string) =>
  new Date(v).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
export const money = (v: number | string) =>
  Number(v).toLocaleString("vi-VN") + " ₫";
export const amount = (s: Row) =>
  s.amount_note ||
  (s.amount_value == null || s.amount_value === ""
    ? "Chưa công bố giá trị"
    : money(s.amount_value));
export const time = (s: string) =>
  new Date(s).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
