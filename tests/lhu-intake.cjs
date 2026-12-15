const { chromium } = require(process.env.FIT_PW || "playwright"),
  fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict"),
  { spawn } = require("child_process"),
  { setTimeout: wait } = require("timers/promises");
(async () => {
  const dir = fs.mkdtempSync(
      path.join(require("node:os").tmpdir(), "fit-browser-"),
    ),
    base = "http://127.0.0.1:3486";
  const web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3486",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        TRUST_PROXY_IP_HEADER: "",
        FIT_DATA_DIR: dir,
        FIT_LOCAL_DEMO: "1",
        FIT_LHU_2026: "1",
        DATABASE_URL: "",
        GEMINI_API_KEY: "",
        ADMIN_EMAIL: "",
        ADMIN_PASSWORD: "",
        SMTP_HOST: "",
        APP_URL: base,
      },
    },
  );
  web.stderr.on("data", (x) => console.log(String(x)));
  let browser, p;
  try {
    for (let i = 0; i < 120; i++) {
      try {
        if ((await fetch(base + "/api/meta")).ok) break;
      } catch {}
      await wait(400);
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(20000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const click = async (name) =>
      p.getByRole("button", { name }).first().click();
    const fill = async (k, v) => p.locator("#" + k).fill(v);
    await p.goto(base);
    await p.waitForLoadState("networkidle");

    const catalog = await (
      await p.request.get(base + "/api/scholarships")
    ).json();
    assert.equal(catalog.total, 14);
    assert.deepEqual(
      catalog.rows.find((s) => s.slug === "lhu-2026-nu-sinh").majors,
      ["Công nghệ thông tin", "An toàn thông tin"],
    );
    catalog.rows.push(
      ...(await (await p.request.get(base + "/api/scholarships?page=2")).json())
        .rows,
    );
    assert.equal(catalog.rows.filter((s) => s.phase === "Đang mở").length, 13);
    assert.equal(catalog.rows.filter((s) => s.phase === "Đã đóng").length, 1);
    const records = [];
    const doc = await browser.newPage({
      viewport: { width: 640, height: 320 },
    });
    const studentPage = p;
    for (const [i, s] of catalog.rows.entries()) {
      const item = await (
        await p.request.get(base + "/api/scholarships/" + s.slug)
      ).json();
      await p.goto(base + "/hoc-bong/" + s.slug);
      await p.locator(".detailgrid").waitFor();
      if (s.closed) {
        assert.equal(await p.locator('a[href$="/dang-ky"]').count(), 0);
        await p.goto(base + "/hoc-bong/" + s.slug + "/dang-ky");
        await p.getByText(/hiện chưa nhận đăng ký/).waitFor();
        const deny = await p.request.post(
          base + "/api/scholarships/" + s.id + "/applications",
          { multipart: { data: "{}" } },
        );
        assert(!deny.ok() && (await deny.text()).includes("đã đóng"));
        console.log("CLOSED", s.slug);
        continue;
      }
      const student_id = String(126000001 + i);
      const values = {
        student_id,
        full_name: "Nguyễn Thị An",
        dob: "2007-03-15",
        phone: "0901234567",
        email: "qa" + i + "@example.test",
      };
      const track = item.questions.find((q) => q.id === "fit_track");
      const fit_track = track.options.at(-1);
      const choices = {
        faculty: "Công nghệ thông tin",
        major: track.tracks[fit_track][0],
        cohort: "K26",
        fit_track,
      };
      const reason = "Kiểm thử hồ sơ " + s.slug;
      const cls = "26CT" + (10 + i);
      await doc.setContent(
        '<meta charset="utf-8"><h1>MINH CHỨNG KIỂM THỬ</h1><p>' +
          student_id +
          " · " +
          reason +
          "</p>",
      );
      const files = [
        {
          name: "Hồ sơ " + student_id + ".pdf",
          mimeType: "application/pdf",
          buffer: await doc.pdf(),
        },
        {
          name: "anh-" + i + ".png",
          mimeType: "image/png",
          buffer: await doc.screenshot(),
        },
      ];
      await p.locator('a[href$="/dang-ky"]').click();
      for (const [k, val] of Object.entries(values)) await fill(k, val);
      await p.selectOption("#gender", "Nữ");
      await click("Tiếp tục");
      await fill("class_name", cls);
      for (const [k, val] of Object.entries(choices))
        await p.selectOption("#" + k, val);
      await fill("fit_reason", reason);
      await click("Tiếp tục");
      await p.locator("form input[type=file]").setInputFiles(files);
      await p.locator("form input[type=checkbox]").last().check();
      const response = p.waitForResponse(
        (r) =>
          r.url().endsWith("/applications") && r.request().method() === "POST",
      );
      await click("Nộp hồ sơ");
      const res = await response;
      if (!res.ok()) throw Error(s.slug + " " + (await res.text()));
      await p.waitForURL("**/dang-ky-thanh-cong?**", { timeout: 8000 });
      const code = new URL(p.url()).searchParams.get("code");
      assert(code);
      records.push({
        s,
        values,
        choices,
        reason,
        cls,
        files,
        code,
        label: item.questions.find((q) => q.id === "fit_reason").label,
      });
      console.log("SUBMITTED", s.slug);
    }
    assert.equal(records.length, 13);
    async function login(email, password) {
      p = await browser.newPage();
      p.setDefaultTimeout(10000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(base + "/admin");
      await fill("email", email);
      await fill("password", password);
      await click("Đăng nhập");
      await p.getByRole("heading", { name: "Tổng quan" }).waitFor();
    }
    await login(
      ...fs
        .readFileSync(path.join(dir, "admin-local.txt"), "utf8")
        .trim()
        .split(/\r?\n/),
    );
    const admin = p;
    const teacher = {
      email: "teacher@example.test",
      name: "Giảng viên QA",
      role: "EDITOR",
      active: true,
      password: require("crypto").randomUUID(),
    };
    const created = await p.request.post(base + "/api/admin/admins", {
      data: teacher,
    });
    assert(created.ok(), await created.text());
    const dashboard = await (
      await p.request.get(base + "/api/admin/dashboard")
    ).json();
    assert.equal(dashboard.total, 13);
    await login(teacher.email, teacher.password);
    const instructor = p;
    for (const [
      i,
      { s, values, choices, reason, cls, files, code, label },
    ] of records.entries()) {
      p = instructor;
      await p.goto(base + "/admin/xet-duyet?scholarship=" + s.id);
      await p
        .locator("tr")
        .filter({ hasText: code })
        .getByRole("button", { name: "Xét duyệt" })
        .click();
      const modal = p.locator("dialog.fit-review");
      await modal.locator("#status").waitFor();
      const content = await modal.innerText();
      for (const t of [
        code,
        s.title,
        ...Object.values(values),
        ...Object.values(choices),
        "Nữ",
        cls,
        label,
        reason,
      ])
        assert(content.includes(t), "Thiếu " + t + " trong " + s.slug);
      for (const f of files) {
        const link = modal.locator("a").filter({ hasText: f.name });
        if (i === 0 && /\.(png|pdf)$/i.test(f.name)) {
          const preview = link.locator("..").locator(".proof-preview");
          await preview.getByRole("button").click();
          if (f.name.endsWith(".png")) {
            await preview.locator("img").waitFor();
            await preview.locator("img").evaluate(img => img.decode());
          } else {
            await preview.locator('iframe[src^="blob:"]').waitFor();
          }
          await preview.getByRole("button").click();
        }
        const url = await link.getAttribute("href");
        const unauth = await studentPage.request.get(
          new URL(url, base).origin + new URL(url, base).pathname,
        );
        assert([401, 403].includes(unauth.status()), "Tệp riêng tư");
        const download = p.waitForEvent("download");
        await link.click();
        const dl = await download;
        assert.equal(dl.suggestedFilename(), f.name);
        assert(fs.readFileSync(await dl.path()).equals(f.buffer));
      }
      const status = ["APPROVED", "REJECTED", "NEED_MORE"][i % 3];
      await modal.locator("#status").selectOption(status);
      await modal.locator("#note_to_student").fill("Phản hồi " + s.slug);
      await modal.locator("#note_internal").fill("Nội bộ " + code);
      await modal.locator("input[type=checkbox]").uncheck();
      const patch = p.waitForResponse((r) => r.request().method() === "PATCH");
      await modal.getByRole("button", { name: "Lưu kết quả" }).click();
      const result = await patch;
      if (!result.ok()) throw Error(await result.text());
      await modal.waitFor({ state: "hidden" });
      p = admin;
      await p.goto(base + "/admin/ho-so?scholarship=" + s.id);
      await p
        .locator("tr")
        .filter({ hasText: code })
        .getByRole("button", { name: "Xem hồ sơ" })
        .click();
      const check = p.locator("dialog.fit-review");
      assert.equal(await check.locator("#status").inputValue(), status);
      assert.equal(
        await check.locator("#note_internal").inputValue(),
        "Nội bộ " + code,
      );
      assert.equal(
        await check.locator("#note_to_student").inputValue(),
        "Phản hồi " + s.slug,
      );
      assert.equal(await check.locator("a").count(), 2);
      assert((await check.innerText()).includes(reason));
      p = studentPage;
      await p.goto(base + "/tra-cuu");
      await fill("student_id", values.student_id);
      await fill("email", values.email);
      await click("Tra cứu");
      const panel = p.locator(".panel").filter({ hasText: code });
      await panel.waitFor();
      const visible = await panel.innerText();
      assert(!visible.includes("Nội bộ"));
      if (status === "NEED_MORE") {
        assert(visible.includes("Phản hồi " + s.slug));
        const extra = {
          name: "bo-sung-" + i + ".jpg",
          mimeType: "image/jpeg",
          buffer: await doc.screenshot({ type: "jpeg" }),
        };
        await panel.locator("input[type=file]").setInputFiles(extra);
        await click("Gửi bổ sung");
        await panel.locator(".student-status.REVIEWING").waitFor();
        p = instructor;
        await p.goto(base + "/admin/xet-duyet?scholarship=" + s.id);
        await p
          .locator("tr")
          .filter({ hasText: code })
          .getByRole("button", { name: "Xét duyệt" })
          .click();
        await modal.locator("#status").waitFor();
        assert.equal(await modal.locator("#status").inputValue(), "REVIEWING");
        assert.equal(await modal.locator("a").count(), 3);
        const dl = p.waitForEvent("download");
        await modal.locator("a").filter({ hasText: extra.name }).click();
        assert(fs.readFileSync(await (await dl).path()).equals(extra.buffer));
      } else
        assert(
          !visible.includes("Phản hồi") &&
            !visible.includes("Không đạt") &&
            !visible.includes("Đạt"),
        );
      console.log("VERIFIED", s.slug, status);
    }
    // The same application remains throttled even without a proxy.
    for (let attempt = 2; attempt <= 6; attempt++) {
      const response = await studentPage.request.post(
        base + "/api/scholarships/" + records[0].s.id + "/applications",
        {
          multipart: {
            data: JSON.stringify({ student_id: records[0].values.student_id }),
          },
        },
      );
      assert.equal(response.status(), attempt === 6 ? 429 : 400);
    }
    const current=await (await admin.request.get(base+"/api/admin/dashboard?academic_year=2026-2027")).json();
    assert.equal(current.undated,13);assert.equal(current.early+current.late,0);
    assert.equal(current.confirmed,0);assert.equal(current.awarded,5);
    assert.equal(current.unpriced,0);
    const Excel=require("exceljs"),zip=require("jszip");
    const report=new Excel.Workbook();
    await report.xlsx.load(await (await admin.request.get(base+"/api/admin/report?academic_year=2026-2027")).body());
    const sheet=report.worksheets[0], column=sheet.getRow(1).values.indexOf("Đơn chưa phân loại hạn");
    assert.equal(sheet.getRow(2).getCell(column).value,13);
    const pathA=base+"/api/admin/scholarships/"+records[0].s.id+"/";
    const archive=await zip.loadAsync(await (await admin.request.get(pathA+"files.zip")).body());
    for(const file of records[0].files)assert((await Object.values(archive.files).find(e=>e.name.endsWith(file.name)).async("nodebuffer")).equals(file.buffer));
    const book=new Excel.Workbook();
    await book.xlsx.load(await (await admin.request.get(pathA+"export")).body());
    const row=book.worksheets[0].getRow(2).values;
    for(const field of [records[0].reason,records[0].code,records[0].values.email])assert(row.includes(field));
    assert.equal((await instructor.request.get(base+"/api/admin/application-export")).status(),403);
    assert.equal((await instructor.request.get(pathA+"export")).status(),403);
    console.log("PASS report, XLSX, ZIP, editor restrictions");
    assert.deepEqual(errors, []);
    console.log("PASS 13 applications, 30 downloads, 13 reviews, 1 closed");
  } catch (e) {
    console.log(e.stack);
    if (p) console.log((await p.locator("body").innerText()).slice(0, 650));
    process.exitCode = 1;
  } finally {
    await browser?.close();
    web.kill();
  }
})();
