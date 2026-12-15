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
    base = "http://127.0.0.1:3482";
  const web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3482",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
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
    const photo = async (name) => {
      await p.evaluate(() => document.fonts.ready);
      await wait(350);
      await p.screenshot({
        path: path.join(
          require("node:os").tmpdir(),
          "lhu-admin-" + name + ".png",
        ),
      });
    };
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
    for (const s of catalog.rows) {
      assert(s.source && s.cover && !s.deadline_at);
      if (s.slug.endsWith("-ngoai-ngu"))
        assert.deepEqual(s.majors, ["Thương mại điện tử"]);
      const item = await (
        await p.request.get(base + "/api/scholarships/" + s.slug)
      ).json();
      assert(
        item.eligibility &&
          item.registration &&
          item.required_docs &&
          item.amount_note,
      );
    }
    for (const width of [390, 1440]) {
      await p.setViewportSize({ width, height: 844 });
      const start = Date.now();
      await p.goto(base + "/hoc-bong", { waitUntil: "domcontentloaded" });
      await p.locator(".student-list .card").first().waitFor();
      const elapsed = Date.now() - start;
      console.log("LIST", width, elapsed, "ms");
      assert.equal(await p.locator(".student-list .card").count(), 12);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.getByRole("button", { name: "2", exact: true }).click();
      await p.waitForFunction(
        () => document.querySelectorAll(".student-list .card").length === 2,
      );
    }
    await p.goto(base);
    await p.locator(".bd-urgent").waitFor();
    assert.equal(await p.locator(".bd-urgent b").innerText(), "0");
    await p.locator(".bd-urgent").click();
    await p.locator(".bd-empty button").click();
    assert.equal(await p.locator(".bd-pin").count(), 9);
    await p.setViewportSize({ width: 1440, height: 840 });
    await p.mouse.move(10, 10);
    await photo("lhu2026");
    await click("Trang sau");
    assert.equal(await p.locator(".bd-pin").count(), 5);
    await p.goto(base + "/hoc-bong/lhu-2026-nu-sinh");
    await p
      .getByText(/0981 50 33 99/)
      .first()
      .waitFor();
    await p.locator('a[href$="/dang-ky"]').click();
    for (const [k, v] of Object.entries({
      student_id: "126000001",
      full_name: "Nguyễn Thị An",
      email: "qa@example.test",
      phone: "0901234567",
    }))
      await fill(k, v);
    await p.selectOption("#gender", "Nữ");
    await click("Tiếp tục");
    await fill("class_name", "26CT1");
    for (const [k, v] of Object.entries({
      faculty: "Công nghệ thông tin",
      major: "Công nghệ thông tin",
      cohort: "K26",
      fit_track: "Chính quy",
    }))
      await p.selectOption("#" + k, v);
    await fill("fit_reason", "Minh chứng kiểm thử");
    await click("Tiếp tục");
    await p.locator("form input[type=checkbox]").last().check();
    await click("Nộp hồ sơ");
    await p.waitForURL("**/dang-ky-thanh-cong?**", { timeout: 8000 });
    await p.goto(base);
    assert.equal(new Set(catalog.rows.map((s) => s.cover)).size, 14);
    await p.locator(".bd-pin").first().click();
    await p.locator(".bd-paper .fit-docs").waitFor();
    const src = await p.locator(".bd-heading img").getAttribute("src");
    await p.locator(".bd-foot a").first().click();
    await p.locator(".detailgrid .fit-docs").waitFor();
    assert.equal(
      await p.locator(".detailgrid article img").first().getAttribute("src"),
      src,
    );
    await p
      .getByRole("link", { name: /Về trang chủ/ })
      .first()
      .click();
    await p.locator(".bd-pin").first().waitFor();
    assert.equal(await p.locator('a[href*="view=detail"]').count(), 0);
    assert(!/1970|Invalid Date/.test(await p.locator("body").innerText()));
    console.log("PASS source, detail, deadlines, pages");
    const [email, password] = fs
      .readFileSync(path.join(dir, "admin-local.txt"), "utf8")
      .trim()
      .split(/\r?\n/);
    await p.goto(base + "/admin");
    await fill("email", email);
    await fill("password", password);
    await click("Đăng nhập");
    await p.getByRole("heading", { name: "Tổng quan" }).waitFor();

    const dashboard = await (
      await p.request.get(base + "/api/admin/dashboard")
    ).json();
    assert.equal(dashboard.open, 13);
    assert.equal(dashboard.closing.length, 0);
    assert.equal(dashboard.duration.length, 14);
    await p.goto(base + "/admin/hoc-bong");
    await p.locator(".fit-program").first().waitFor();
    assert.equal(await p.locator(".fit-program").count(), 14);
    const row = p
      .locator(".fit-program")
      .filter({ hasText: "Nữ sinh ngành kỹ thuật" });
    const id = catalog.rows.find((s) => s.slug === "lhu-2026-nu-sinh").id;
    const apps = await (
      await p.request.get(
        base + "/api/admin/scholarships/" + id + "/applications",
      )
    ).json();
    assert.equal(apps.length, 1);
    assert(JSON.stringify(apps).includes("Minh chứng kiểm thử"));
    await row.locator("a").first().click();
    await p.locator("#title").waitFor();
    await fill("registration", "Hướng dẫn kiểm thử");
    await click("Lưu học bổng");
    await p.waitForURL("**?saved=1", { timeout: 7500 });
    const edited = await (
      await p.request.get(base + "/api/scholarships/lhu-2026-nu-sinh")
    ).json();
    assert.equal(edited.registration, "Hướng dẫn kiểm thử");
    assert(edited.fit_intake && edited.cover);
    const changed = await p.request.put(base + "/api/admin/majors/CNTT", {
      data: { name: "CNTT kiểm thử", active: true },
    });
    assert(changed.ok(), await changed.text());
    const renamed = await (
      await p.request.get(base + "/api/scholarships/lhu-2026-nu-sinh")
    ).json();
    assert(renamed.majors.includes("CNTT kiểm thử"));
    assert(
      renamed.questions
        .find((q) => q.tracks)
        .tracks["Chính quy"].includes("CNTT kiểm thử"),
    );
    assert.deepEqual(errors, []);
    console.log("PASS admin visibility and public parity");
  } catch (e) {
    console.log(e.message);
    if (p) console.log((await p.locator("body").innerText()).slice(0, 650));
    process.exitCode = 1;
  } finally {
    await browser?.close();
    web.kill();
  }
})();
