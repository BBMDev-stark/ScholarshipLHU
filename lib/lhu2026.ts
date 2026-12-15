import { photos } from "./lhu-images";
import type { Query } from "./db";

const admissions = "https://hocphilachonglhu.lhu.edu.vn/";
const guide =
  "https://tuyensinh.lhu.edu.vn/640/43453/Huong-dan-nhap-hoc-truc-tuyen-cho-tan-sinh-vien-2026.html";
const hardship =
  "https://lhu.edu.vn/619/50990/Thong-bao-tiep-nhan-ho-so-dang-ky-Hoc-bong-ho-tro-sinh-vien-co-hoan-canh-kho-khan-QHQT-LHU-nam-hoc-20262027.html";
const tier = "Giảm 5.500.000 đ";
const fit = [
  "Công nghệ thông tin",
  "An toàn thông tin",
  "Trí tuệ nhân tạo",
  "Thương mại điện tử",
  "Truyền thông đa phương tiện",
];
const policies: [string, string, string, string, string, string[]?][] = [
  [
    "nu-sinh",
    "Nữ sinh ngành kỹ thuật",
    "NOI_BO",
    "Giảm 5.500.000 đ học phí",
    "Nữ thí sinh học Công nghệ thông tin hoặc An toàn thông tin thuộc hệ chính quy.",
    [
      "Công nghệ thông tin",
      "An toàn thông tin",
      "Công nghệ kỹ thuật điện, điện tử",
      "Công nghệ kỹ thuật điều khiển và tự động hóa",
      "Công nghệ kỹ thuật cơ khí",
      "Công nghệ kỹ thuật cơ điện tử",
      "Công nghệ kỹ thuật ô tô",
    ],
  ],
  [
    "tai-nang",
    "Tài năng",
    "THANH_TICH",
    "Giảm 30%, 50% hoặc 100% học phí",
    "Thí sinh có giải từ cấp tỉnh ở các lĩnh vực khoa học công nghệ, thi học sinh giỏi, sáng tạo thanh thiếu niên, văn hóa hoặc thể thao. Giải Nhất hoặc Nhì được giảm 100%, giải Ba 50%, giải Khuyến khích 30%.",
  ],
  [
    "thu-khoa",
    "Thủ khoa",
    "THANH_TICH",
    "Giảm 100% học phí",
    "Thí sinh đứng đầu khoa về điểm thi đầu vào.",
  ],
  [
    "doanh-nghiep",
    "Doanh nghiệp",
    "NOI_BO",
    "Giảm 5.500.000 đ học phí",
    "Áp dụng theo ngành tuyển sinh. Danh sách bao gồm Trí tuệ nhân tạo và Thương mại điện tử. Danh mục của chính sách này không ghi ngành Công nghệ thông tin.",
    [
      "Trí tuệ nhân tạo",
      "Thương mại điện tử",
      "Công nghệ kỹ thuật công trình xây dựng",
      "Tài chính - Ngân hàng",
      "Công nghệ thực phẩm",
      "Khoa học môi trường",
      "Quan hệ công chúng",
      "Quản lý công nghiệp",
    ],
  ],
  [
    "dong-hanh",
    "Đồng hành (Hiếu học)",
    "NOI_BO",
    "Giảm 50% học phí",
    "Cha, mẹ hoặc anh chị em ruột của thí sinh đang theo học tại LHU.",
  ],
  [
    "giao-duc",
    "Giáo dục",
    "NOI_BO",
    "Giảm 50% học phí",
    "Thí sinh là con đẻ hoặc con nuôi hợp pháp của thành viên ban giám hiệu THPT, ban giám đốc trung tâm GDTX-GDNN hoặc trưởng, phó phòng thuộc Sở GD&ĐT.",
  ],
  [
    "thu-linh",
    "Thủ lĩnh thanh niên",
    "THANH_TICH",
    tier,
    "Thí sinh từng giữ chức bí thư chi đoàn, ủy viên ban chấp hành Đoàn trường, lớp trưởng hoặc lớp phó ở THPT. Trường cũng nêu lớp trưởng hoặc lớp phó học tập lớp 12.",
  ],
  [
    "ket-nghia",
    "Kết nghĩa và hợp tác giáo dục",
    "NOI_BO",
    tier,
    "Thí sinh đến từ trường THPT có quan hệ kết nghĩa và hợp tác giáo dục với LHU. Xác minh tên trường với bộ phận tuyển sinh.",
  ],
  [
    "khu-vuc",
    "Khu vực",
    "NOI_BO",
    "Giảm học phí theo địa bàn",
    "Theo nơi học lớp 12 và địa giới trước sáp nhập. Phú Yên (trừ TP Tuy Hòa) được giảm 5.500.000 đ. Bình Phước, Bình Định, Lâm Đồng hoặc các huyện cũ Thống Nhất, Định Quán, Tân Phú, Cẩm Mỹ, Xuân Lộc, Vĩnh Cửu của Đồng Nai được giảm 3.500.000 đ.",
  ],
  [
    "tiep-suc",
    "Tiếp sức",
    "NOI_BO",
    "Giảm học phí theo diện xét",
    "Diện nguyên quán Quảng Nam – Đà Nẵng (TP Đà Nẵng) giảm 5.500.000 đ. Diện có cha, mẹ hoặc anh chị em ruột đã học tại LHU giảm 3.500.000 đ.",
  ],
  [
    "tron-khoa",
    "Đóng trọn khóa",
    "NOI_BO",
    "Giảm 10% học phí",
    "Thí sinh thanh toán học phí cho toàn bộ khóa học.",
  ],
  [
    "ngay-vang",
    "Ngày vàng nhập học",
    "NOI_BO",
    "Giảm 2–3 triệu đồng học kỳ 1",
    "Thí sinh hoàn thành nhập học sớm trong khoảng thời gian LHU quy định. Liên hệ tuyển sinh để xác nhận ngày và mức giảm.",
  ],
  [
    "ngoai-ngu",
    "Năng lực ngoại ngữ",
    "THANH_TICH",
    "Giảm 50% học phí",
    "Thí sinh chương trình song ngữ có chứng chỉ IELTS đạt từ 5.0.",
  ],
];

export async function importLhu2026(q: Query) {
  await importPolicies(q);
  const updated = await q(
    "INSERT INTO scholarship_imports(name) VALUES ('lhu-2026-photos-v1') ON CONFLICT DO NOTHING RETURNING name",
  );
  if (!updated.length) return;
  for (const [key, photo] of Object.entries(photos)) {
    await q(
      "UPDATE scholarships SET data=data || $1::jsonb WHERE slug=$2 AND data ? 'source' AND data->>'cover' IN ('/lhu-admission.jpg','/lhu-graduation.jpg')",
      [JSON.stringify({ cover: photo.cover }), "lhu-2026-" + key],
    );
  }
  await q(
    "UPDATE scholarships SET data=data || $1::jsonb WHERE slug='lhu-2026-ngoai-ngu' AND data->>'required_docs' LIKE 'Trang chính sách chưa nêu%' ",
    [
      JSON.stringify({
        required_docs:
          "Chứng chỉ IELTS từ 5.0 trở lên. LHU chưa quy định hình thức nộp bản sao trên trang chính sách.",
      }),
    ],
  );
}
async function importPolicies(q: Query) {
  const inserted = await q(
    "INSERT INTO scholarship_imports(name) VALUES ('lhu-2026-v3') ON CONFLICT DO NOTHING RETURNING name",
  );
  if (!inserted.length) return;
  // Retain IDs and all application history. Never reuse a sample's identity.
  await q(
    "UPDATE scholarships SET publication='HIDDEN', closed=true, data=data || jsonb_build_object('archived_demo',true) WHERE slug ~ '^hoc-bong-mau-[1-9]$' AND data->>'demo'='true' AND NOT deleted",
  );
  async function add(
    key: string,
    title: string,
    category: string,
    info: Record<string, unknown>,
  ) {
    await q(
      "INSERT INTO scholarships(slug,title,category,year,publication,closed,published_at,data) VALUES($1,$2,$3,'2026-2027','PUBLISHED',$5,now(),$4) ON CONFLICT(slug) DO UPDATE SET data=excluded.data,closed=excluded.closed WHERE scholarships.data ? 'source' AND scholarships.open_at IS NULL",
      [
        "lhu-2026-" + key,
        "Học bổng " + title,
        category,
        JSON.stringify({
          cohorts: [],
          majors: [],
          form_config: {},
          questions: [],
          cover: "/lhu-graduation.jpg",
          ...info,
        }),
        !info.fit_intake,
      ],
    );
  }
  await add("qhqt", "Hỗ trợ hoàn cảnh khó khăn QHQT LHU", "KHO_KHAN", {
    source: hardship,
    scope: "Sinh viên đang học và tân sinh viên 2026–2027",
    deadline_label: "Trước 04/03/2026",
    amount_note: "Vay không lãi hoặc tài trợ không hoàn trả",
    eligibility:
      "Sinh viên LHU đang học và tân sinh viên khó khăn nhập học năm 2026–2027. Áp dụng thêm Điều 2 của quy chế Quỹ theo Quyết định 1008/QĐ-ĐHLH. Nhà tài trợ chỉ định người nhận hỗ trợ không hoàn trả.",
    required_docs:
      "Đơn trình bày khó khăn kinh tế có xác nhận của phụ huynh, cố vấn học tập và chính quyền nơi thường trú. Nếu thuộc diện tương ứng, bổ sung sổ hộ nghèo hoặc cận nghèo, xác nhận ưu tiên, giấy tờ về cha mẹ mất khả năng lao động hoặc thương tật, khuyết tật.",
    evidence: [
      "Tân sinh viên: học bạ lớp 12 từ Khá, hạnh kiểm Tốt.",
      "Năm nhất: bảng điểm và kết quả rèn luyện học kỳ 1 đều từ Khá.",
      "Từ năm hai: kết quả học tập và rèn luyện của hai học kỳ liền kề đều từ Khá.",
    ],
    registration:
      "Đợt đã kết thúc. Sinh viên đang học nộp tại Văn phòng Khoa. Tân sinh viên liên hệ Trung tâm Tuyển sinh và Quan hệ công chúng. Mỗi khoa đề cử 5 hồ sơ, số này không phải số suất được cấp.",
    review_time:
      "Lịch theo thông báo: tiếp nhận kết quả từ nhà tài trợ ngày 05/05/2026, Quỹ họp và công bố trong khoảng 15–20/05/2026.",
  });
  for (const [
    key,
    title,
    category,
    amount_note,
    eligibility,
    majors = [],
  ] of policies) {
    const applicable = (majors.length ? majors : fit).filter((m) =>
      fit.includes(m),
    );
    const tracks: Record<string, string[]> = {};
    if (key !== "ngoai-ngu") {
      tracks["Chính quy"] = applicable;
      if (applicable.includes(fit[0]))
        tracks["Chính quy Việt – Nhật"] = [fit[0]];
      tracks["Chính quy Việt – Hoa"] = applicable.filter((m) => m !== fit[1]);
    }
    if (key !== "nu-sinh") tracks["Song ngữ"] = [fit[3]];
    await add(key, title, category, {
      source: admissions,
      guide,
      scope: "Tuyển sinh 2026 · Khoa Công nghệ thông tin",
      cover: "/lhu-admission.jpg",
      fit_intake: true,
      cohorts: ["K26"],
      form_config: {
        files: {
          show: true,
          required: false,
          hint: "Có thể đính kèm minh chứng phù hợp để Khoa đối chiếu.",
        },
      },
      questions: [
        {
          id: "fit_track",
          label: "Chương trình đào tạo",
          type: "SELECT",
          required: true,
          options: Object.keys(tracks),
          tracks,
        },
        {
          id: "fit_reason",
          label: (
            {
              "nu-sinh": "Xác nhận diện nữ sinh và ngành trúng tuyển",
              "tai-nang": "Tên cuộc thi, cấp tổ chức, năm và giải đạt được",
              "thu-khoa": "Điểm thi đầu vào và phương thức xét tuyển",
              "doanh-nghiep":
                "Ngành trúng tuyển và thông tin xác nhận nhập học",
              "dong-hanh":
                "Quan hệ với người thân và chương trình người thân đang học tại LHU",
              "giao-duc": "Chức vụ và đơn vị công tác của cha hoặc mẹ",
              "thu-linh": "Chức vụ, trường THPT và năm học đảm nhiệm",
              "ket-nghia": "Tên và địa phương của trường THPT",
              "khu-vuc": "Trường lớp 12 và địa chỉ trước sáp nhập",
              "tiep-suc":
                "Nguyên quán hoặc quan hệ với người thân từng học tại LHU",
              "tron-khoa": "Thông tin đóng học phí trọn khóa",
              "ngay-vang": "Ngày hoàn tất nhập học",
              "ngoai-ngu": "Điểm IELTS và ngày cấp chứng chỉ",
            } as Record<string, string>
          )[key],
          type: "TEXTAREA",
          required: true,
        },
      ],
      amount_note,
      eligibility,
      majors: [...new Set(Object.values(tracks).flat())],
      required_docs:
        "Trang chính sách chưa nêu danh mục minh chứng riêng cho diện này. Hãy xác nhận giấy tờ và thời hạn với Trung tâm Tuyển sinh và Quan hệ công chúng LHU.",
      registration:
        "Gửi thông tin và minh chứng trên cổng FIT để Khoa kiểm tra và phản hồi. Việc đăng ký tại Khoa không thay thế thủ tục nhập học hay quyết định cấp học bổng của LHU. Liên hệ tuyển sinh 0251 3952 188 hoặc 0981 50 33 99.",
    });
  }
}
