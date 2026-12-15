import { photos } from "@/lib/lhu-images";
import { Row } from "@/lib/shared";
export function Evidence({ s }: { s: Row }) {
  const reason = s.questions?.find((q: Row) => q.id === "fit_reason");
  return (
    <section className="fit-docs">
      <h2>Hồ sơ cần chuẩn bị</h2>
      <div>
        {s.eligibility && (
          <>
            <strong>Điều kiện xét</strong>
            <p>{s.eligibility}</p>
          </>
        )}
        <strong>Minh chứng và giấy tờ</strong>
        <p>{s.required_docs || "Chưa công bố danh mục giấy tờ."}</p>
        {!!s.evidence?.length && (
          <ul>
            {s.evidence.map((line: string) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {reason && (
          <p className="fit-declare">
            <b>Thông tin khai tại FIT</b>
            <br />
            {reason.label}
          </p>
        )}
        {s.source && (
          <a href={s.source} target="_blank" rel="noreferrer">
            Đối chiếu thông báo của LHU ↗
          </a>
        )}
      </div>
    </section>
  );
}
export function ScholarshipBody({
  s,
  compact = false,
}: {
  s: Row;
  compact?: boolean;
}) {
  const photo = photos[s.slug?.replace(/^lhu-2026-/, "")];
  const track = s.questions?.find((q: Row) => q.tracks);
  return (
    <article style={{ minWidth: 0, overflowWrap: "anywhere" }}>
      {!compact && (
        <img
          src={s.cover || "/lhu-graduation.jpg"}
          alt={
            s.cover === "/lhu-admission.jpg"
              ? "Tuyển sinh Đại học Lạc Hồng"
              : "Ảnh minh họa - " + s.title
          }
          style={{
            display: "block",
            width: "100%",
            maxHeight: 390,
            objectFit: "contain",
            marginBottom: 10,
          }}
        />
      )}
      {!compact && photo && photo.cover === s.cover && (
        <p style={{ marginTop: 0, fontSize: 13 }}>
          <a href={photo.article} target="_blank" rel="noreferrer">
            Ảnh minh họa từ Đại học Lạc Hồng ↗
          </a>
        </p>
      )}
      {s.scope && <strong>{String(s.scope).replaceAll("\u00b7", "-")}</strong>}
      <Evidence s={s} />
      {compact ? null : (
        <>
          {track && (
            <section>
              <h2>Chương trình và ngành áp dụng</h2>
              {track.options.map((o: string) => (
                <p key={o}>
                  <b>{o}</b> - {track.tracks[o]?.join(", ")}
                </p>
              ))}
            </section>
          )}
          {s.description && (
            <>
              <h2>Giới thiệu học bổng</h2>
              <div dangerouslySetInnerHTML={{ __html: s.description }} />
            </>
          )}
          {[
            [
              "Ngành áp dụng",
              track ? null : s.majors?.join(", ") || "Tất cả ngành",
            ],
            ["Khóa áp dụng", s.cohorts?.join(", ") || "Tất cả khóa"],
            ["Cách đăng ký", s.registration],
            ["Thời gian xét", s.review_time],
            [
              "Chu kỳ",
              {
                HANG_NAM: "Hằng năm",
                MOT_LAN: "Một lần",
                HOC_KY: "Mỗi học kỳ",
              }[s.cycle as string],
            ],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <section key={k}>
                <h2>{k}</h2>
                <p>{v || "Chưa công bố"}</p>
              </section>
            ))}
          {s.source && (
            <section>
              <h2>Nguồn Đại học Lạc Hồng</h2>
              <p>
                <a href={s.source} target="_blank" rel="noreferrer">
                  {s.guide
                    ? "Chính sách chính quy và song ngữ 2026"
                    : "Thông báo Quỹ QHQT"}{" "}
                  ↗
                </a>
              </p>
              {s.guide && (
                <>
                  <a href={s.guide} target="_blank" rel="noreferrer">
                    Hướng dẫn nhập học ↗
                  </a>
                  <details style={{ marginTop: 16 }}>
                    <summary style={{ cursor: "pointer" }}>
                      Xem bảng học bổng chính quy do LHU công bố
                    </summary>
                    {[5, 6].map((n) => (
                      <a
                        key={n}
                        href={"/lhu-guide-" + n + ".png"}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <img
                          loading="lazy"
                          style={{ width: "100%" }}
                          src={"/lhu-guide-" + n + ".png"}
                          alt={"Bảng chính sách chính quy, phần " + (n - 4)}
                        />
                      </a>
                    ))}
                    <a
                      href="https://lhu.edu.vn/640/53375/Dai-hoc-Lac-Hong-cong-bo-nguong-dam-bao-chat-luong-dau-vao-dai-hoc-va-hoc-bong-khung-nam-hoc-2026-2027.html"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Bài công bố và bảng gốc ↗
                    </a>
                  </details>
                </>
              )}
            </section>
          )}
          <h2>Tài liệu đính kèm</h2>
          {s.attachments?.length ? (
            s.attachments.map((f: Row) => (
              <p key={f.id}>
                <a href={"/api/files/" + f.id}>{f.name} ↓</a>
              </p>
            ))
          ) : (
            <p>Chưa có tài liệu đính kèm.</p>
          )}
        </>
      )}
    </article>
  );
}
