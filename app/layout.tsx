import "./style.css";
import "./admin.css";
import "./student.css";
import "./board.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "FIT Scholarship Hub - Đại học Lạc Hồng",
  description:
    "Cổng học bổng Khoa Công nghệ thông tin, Trường Đại học Lạc Hồng",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
