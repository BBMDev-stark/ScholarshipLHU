import { NextRequest, NextResponse, after } from "next/server";
import bcrypt from "bcryptjs";
import { db, config, digest, flatten, secret } from "@/lib/db";
import { adminRoute } from "@/lib/manage";
import {
  actor,
  catalogs,
  deliver,
  Fault,
  fileLink,
  handleForm,
  limit,
  need,
  scholarship,
  session,
  validLink,
} from "@/lib/service";
import { phase } from "@/lib/shared";
import { opportunities, reminders } from "@/lib/opportunities";
export const dynamic = "force-dynamic";
async function route(
  req: NextRequest,
  c: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path: p } = await c.params;
    const { q } = await db();
    const m = req.method,
      u = req.nextUrl;
    if (m !== "GET" && req.headers.get("origin"))
      need(
        req.headers.get("origin") === (process.env.APP_URL || u.origin) ||
          (!process.env.DATABASE_URL &&
            ["127.0.0.1", "localhost"].includes(
              new URL(req.headers.get("origin")!).hostname,
            ) &&
            new URL(req.headers.get("origin")!).host ===
              req.headers.get("host")),
        "Nguồn yêu cầu không hợp lệ",
        403,
      );
    const json = (v: unknown) =>
      NextResponse.json(v, { headers: { "Cache-Control": "no-store" } });
    if (p.join("/") === "admin/auth/login" && m === "POST") {
      await limit(
        q,
        "login:" +
          (req.headers.get(process.env.TRUST_PROXY_IP_HEADER || "__none") ||
            "local"),
        12,
      );
      const v = await req.json();
      const [a] = await q("SELECT * FROM admins WHERE email=$1 AND active", [
        String(v.email).trim().toLowerCase(),
      ]);
      need(
        a && (await bcrypt.compare(String(v.password), a.hash)),
        "Email hoặc mật khẩu không đúng",
        401,
      );
      await q("UPDATE admins SET last_login_at=now() WHERE id=$1",[a.id]);
      const token = secret();
      await q("INSERT INTO sessions VALUES($1,$2,now()+interval '8 hours')", [
        digest(token),
        a.id,
      ]);
      const r = json({ ok: true });
      r.cookies.set("fit_session", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.APP_URL?.startsWith("https:"),
        path: "/",
        maxAge: 28800,
      });
      return r;
    }
    if (p.join("/") === "admin/auth/logout" && m === "POST") {
      await q("DELETE FROM sessions WHERE token=$1", [
        digest(req.cookies.get("fit_session")?.value || ""),
      ]);
      const r = json({ ok: true });
      r.cookies.delete("fit_session");
      return r;
    }
    if (p.join("/") === "jobs/mail" && m === "POST") {
      need(
        process.env.MAIL_JOB_SECRET &&
          req.headers.get("authorization") ===
            "Bearer " + process.env.MAIL_JOB_SECRET,
        "Không được phép",
        403,
      );
      await reminders();
      await deliver();
      return json({ ok: true });
    }
    if (
      ["resources", "subscribe", "calendar", "recommendations"].includes(
        p[0],
      ) ||
      (p[0] === "admin" && ["resources", "extract"].includes(p[1]))
    ) {
      const action = p[0] === "admin" ? p[1] : p[0];
      need(
        action === "resources"
          ? m === "GET" || (p[0] === "admin" && m === "POST")
          : m === (action === "calendar" ? "GET" : "POST"),
        "Phương thức không hợp lệ",
        405,
      );
      const result = await opportunities(req, p);
      if (action === "subscribe") after(() => deliver().catch(() => {}));
      return result instanceof Response ? result : json(result);
    }
    if (p[0] === "admin") {
      const out = await adminRoute(req, p.slice(1));
      if (
        m === "PATCH" ||
        (p[1] === "scholarships" && ["POST", "PUT"].includes(m)) ||
        (["outbox", "results"].includes(p[1]) && m === "POST")
      )
        after(() => deliver().catch(() => {}));
      return out instanceof Response ? out : json(out);
    }
    if (p[0] === "meta") {
      const s = await config(q);
      return json({
        catalogs: (await catalogs(q)).filter((c) => c.active),
        actor: await session(q),
        siteKey: s.captcha ? process.env.TURNSTILE_SITE_KEY : null,
        faculty: s.faculty,
        ai: !!process.env.GEMINI_API_KEY,
        localMail: !process.env.DATABASE_URL && !process.env.SMTP_HOST,
        logo: s.logo || "",
      });
    }
    if (p[0] === "categories")
      return json(
        (await catalogs(q)).filter((c) => c.kind === "category" && c.active),
      );
    if (p[0] === "files") {
      need(/^\d+$/.test(p[1]), "Không tìm thấy tệp", 404);
      const [f] = await q(
        "SELECT f.*,s.publication,s.deleted FROM files f LEFT JOIN scholarships s ON s.id=f.scholarship_id WHERE f.id=$1",
        [p[1]],
      );
      need(f, "Không tìm thấy tệp", 404);
      if (f.application_id && !(await validLink(q, f.id, u))) {
        await actor(q);
        return NextResponse.redirect(
          new URL(await fileLink(q, f.id), process.env.APP_URL || u.origin),
        );
      }
      if (
        !(f.scholarship_id && f.publication === "PUBLISHED" && !f.deleted) &&
        !(await validLink(q, f.id, u))
      )
        await actor(q);
      return new Response(new Uint8Array(f.bytes), {
        headers: {
          "Content-Type": f.mime,
          "Content-Disposition":
            "attachment; filename*=UTF-8''" + encodeURIComponent(f.name),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (p[0] === "scholarships" && m === "GET") {
      if (p[1]) {
        const s = await scholarship(q, p[1], true);
        need(s.publication === "PUBLISHED", "Không tìm thấy học bổng", 404);
        const full =
          !!s.max_applications &&
          Number(
            (
              await q(
                "SELECT count(*) AS n FROM applications WHERE scholarship_id=$1",
                [s.id],
              )
            )[0].n,
          ) >= Number(s.max_applications);
        return json({
          ...s,
          full,
          attachments: await q(
            "SELECT id,name FROM files WHERE scholarship_id=$1",
            [s.id],
          ),
        });
      }
      let rows = (
        await q(
          "SELECT id,slug,title,category,open_at,deadline_at,published_at,closed,jsonb_build_object('cover',data->'cover','fit_intake',data->'fit_intake','source',data->'source','deadline_label',data->'deadline_label','quota',data->'quota','amount_value',data->'amount_value','amount_note',data->'amount_note','majors',data->'majors','cohorts',data->'cohorts') AS data FROM scholarships WHERE publication='PUBLISHED' AND NOT deleted ORDER BY (closed OR COALESCE(deadline_at<now(),false)),deadline_at,id",
        )
      ).map(flatten);
      for (const s of rows) s.phase = phase(s);
      const param = (k: string) => u.searchParams.get(k) || "";
      rows = rows.filter(
        (s) =>
          (!param("category") || s.category === param("category")) &&
          (!param("q") ||
            s.title
              .toLocaleLowerCase("vi")
              .includes(param("q").toLocaleLowerCase("vi"))) &&
          (!param("status") || s.phase === (({SAP_MO:"Sắp mở",DANG_MO:"Đang mở",DA_DONG:"Đã đóng"} as Record<string,string>)[param("status")]||param("status"))) &&
          ["major", "cohort"].every(
            (k) =>
              !param(k) || (!s[k + "s"]?.length || s[k + "s"].includes(param(k))),
          ),
      );
      if (param("sort") === "new")
        rows.sort(
          (a, b) => +new Date(b.published_at) - +new Date(a.published_at),
        );
      if (param("sort") === "value")
        rows.sort(
          (a, b) => Number(b.amount_value || 0) - Number(a.amount_value || 0),
        );
      const page = Number(param("page")||1);need(Number.isSafeInteger(page)&&page>0,"Số trang không hợp lệ");
      return json({
        total: rows.length,
        rows: rows.slice((page - 1) * 12, page * 12),
      });
    }
    if (p[0] === "scholarships" && p[2] === "views" && m === "POST") {
      await q(
        "UPDATE scholarships SET views=views+1 WHERE id=$1 AND publication='PUBLISHED' AND NOT deleted",
        [p[1]],
      );
      return json({ ok: true });
    }
    if (p[0] === "scholarships" && p[2] === "applications" && m === "POST") {
      const out = await handleForm(req, p[1]);
      after(() => deliver().catch(() => {}));
      return json(out);
    }
    if (p.join("/") === "applications/lookup" && m === "POST") {
      const v = await req.json();
      await limit(
        q,
        "lookup:" +
          (req.headers.get(process.env.TRUST_PROXY_IP_HEADER || "__none") ||
            "local"),
        30,
      );
      return json(
        await q(
          "SELECT a.code,a.public_status AS status,a.public_note AS note_to_student,a.created_at,s.title,(SELECT coalesce(json_agg(json_build_object('status',e.status,'note',e.note,'at',e.created_at) ORDER BY e.id),'[]'::json) FROM student_events e WHERE e.application_id=a.id) AS history FROM applications a JOIN scholarships s ON s.id=a.scholarship_id WHERE a.student_id=$1 AND a.email=$2 ORDER BY a.created_at DESC",
          [String(v.student_id), String(v.email).trim().toLowerCase()],
        ),
      );
    }
    if (p.join("/") === "applications/supplement" && m === "POST") {
      return json(await handleForm(req, "supplement"));
    }
    if (p[0] === "applications" && p[1] === "edit") {
      if (m === "PUT") return json(await handleForm(req, "", p[2]));
      need(m === "GET" && !!p[2], "Liên kết không hợp lệ", 404);
      const [r] = await q("SELECT * FROM applications WHERE token=$1", [
        digest(p[2]),
      ]);
      need(r, "Liên kết không hợp lệ", 404);
      const s = await scholarship(q, r.scholarship_id);
      need(
        s.publication === "PUBLISHED" &&
          (r.status === "NEED_MORE" || phase(s) === "Đang mở"),
        "Đã hết thời gian chỉnh sửa. Bạn có thể tra cứu kết quả bằng MSSV và email.",
        410,
      );
      Object.assign(s, r.data.form_snapshot || {});
      const files = await q(
        "SELECT id,name,field FROM files WHERE application_id=$1",
        [r.id],
      );
      return json({
        data: r.data,
        code: r.code,
        status: r.public_status,
        note: r.public_note,
        s,
        files,
      });
    }
    throw new Fault("Không tìm thấy đường dẫn", 404);
  } catch (e) {
    if (!(e instanceof Fault))
      console.error("FIT request:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json(
      {
        success: false,
        error: {
          code: e instanceof Fault ? e.code : "SERVER_ERROR",
          message:
            e instanceof Fault
              ? e.message
              : "Không thể hoàn tất yêu cầu. Vui lòng thử lại.",
        },
      },
      { status: e instanceof Fault ? e.status : 500 },
    );
  }
}
export {
  route as GET,
  route as POST,
  route as PUT,
  route as PATCH,
  route as DELETE,
};
