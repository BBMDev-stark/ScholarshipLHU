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
    base = "http://127.0.0.1:3471";
  const web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3471",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        FIT_DATA_DIR: dir,
        FIT_LOCAL_DEMO: "1",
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
    await photo("bmobile");
    await p.setViewportSize({ width: 1440, height: 840 });
    await photo("b4");
    await click("Nhóm học bổng");
    await p.locator(".bd-search button.secondary").first().click();
    await p.locator(".bd-reset").click();
    await p.getByRole("link",{name:"Mới đăng"}).click();
    await p.locator(".student-list .card").first().waitFor();
    await p.goto(base);
    await p.locator(".bd-pin").first().waitFor();
    await p.locator(".bd-pin").first().hover();
    await photo("bhover");
    await p.locator(".bd-pin").first().click();
    await p.locator(".bd-paper article").waitFor();
    await photo("bdetail");
    await click("Lưu học bổng");
    await p.keyboard.press("Escape");
    await click("Mở rộng bảng");
    await click("Mở menu");
    await photo("bmenu");
    await p.getByRole("button", { name: /Học bổng đã lưu/ }).click();
    assert.equal(await p.locator(".bd-pin").count(), 1);
    await p.locator(".bd-reset").click();
    await click("Thoát toàn màn hình");
    await click("Tìm kiếm & bộ lọc");
    await p.locator(".bd-search input[type=search]").fill("tai nang");
    await click("Xem 1 kết quả");
    await p.locator(".bd-reset").click();
    await click("Phóng to");
    await p.mouse.move(750, 260);
    await p.mouse.down();
    await p.mouse.move(640, 260, { steps: 8 });
    await p.mouse.up();
    assert(await p.locator(".bd-view").evaluate((v) => v.scrollLeft > 200));
    await click("Đặt lại");
    await p.locator(".bd-wide summary").click();
    await p.locator(".bd-wide details button").click();
    await p.locator(".bd-reset").click();
    await click("Tìm kiếm & bộ lọc");
    await p.locator(".bd-search input[type=search]").fill("no-match-099999");
    await click("Xem 0 kết quả");
    await p.locator(".bd-empty button").click();
    await p.locator(".bd-pin").first().click();
    await p.locator('.bd-foot a[href$="/dang-ky"]').click();
    await p.locator("#student_id").waitFor();
    console.log("PASS board, dialog, saves, search, zoom, drawer");

    const [email, password] = fs
      .readFileSync(path.join(dir, "admin-local.txt"), "utf8")
      .trim()
      .split(/\r?\n/);
    await p.goto(base + "/admin");
    await fill("email", email);
    await fill("password", password);
    await click("Đăng nhập");
    await p.getByRole("heading", { name: "Tổng quan" }).waitFor();
    const create = async (title) => {
      let r = await p.request.post(base + "/api/admin/scholarships", {
        headers: { Origin: base },
        data: {
          title,
          category: "THANH_TICH",
          publication: "PUBLISHED",
          year: "2026-2027",
          open_at: new Date(Date.now() - 100000),
          deadline_at: new Date(Date.now() + 28 * 86400000),
          amount_value: 5000000,
          quota: 5,
        },
      });
      if (!r.ok()) throw Error(await r.text());
    };
    for (const title of [
      "Nữ sinh công nghệ",
      "Ươm mầm sáng tạo",
      "Nghiên cứu khoa học",
      "An toàn thông tin",
      "Đồng hành sinh viên",
    ])
      await create("Học bổng " + title);
    await p.goto(base);
    await p.waitForLoadState("networkidle");
    assert.equal(await p.locator(".bd-pin").count(), 9);
    for (const [width, height] of [
      [1850, 850],
      [1366, 768],
      [1024, 768],
      [768, 1024],
      [390, 844],
      [320, 660],
    ]) {
      await p.setViewportSize({ width, height });
      await photo("bn" + width);
      const metrics = await p.evaluate(() => {
        let boxes = [...document.querySelectorAll(".bd-pin")].map((el) =>
          el.getBoundingClientRect(),
        );
        return [
          document.documentElement.scrollWidth,
          boxes.filter((a, i) =>
            boxes.some(
              (b, j) =>
                j > i &&
                a.top < b.bottom &&
                a.bottom > b.top &&
                a.left < b.right &&
                a.right > b.left,
            ),
          ).length,
        ];
      });
      assert.deepEqual(metrics, [width, 0]);
      console.log("PASS viewport", width);
    }
    await create("Học bổng thử phân trang");
    await p.reload();
    await click("Trang sau");
    assert.equal(await p.locator(".bd-pin").count(), 1);
    await photo("bpage2");
    await click("Trang trước");
    assert.equal(await p.locator(".bd-pin").count(), 9);
    await p.setViewportSize({ width: 1440, height: 840 });
    await p.locator(".bd-info button").first().click();
    assert.equal(await p.locator(".bd-pin").count(), 2);
    await p.locator(".bd-reset").click();
    assert.equal(await p.locator(".portal,footer").count(), 0);
    for (let id = 1; id <= 10; id++) {
      const r = await p.request.delete(base + "/api/admin/scholarships/" + id, {
        headers: { Origin: base },
      });
      if (!r.ok()) throw Error(await r.text());
    }
    await p.reload();
    await p.locator(".bd-empty a").waitFor();
    assert.equal(await p.locator(".bd-pin,.bd-pages,.bd-zoom").count(), 0);
    assert.equal(
      await p.locator(".bd-empty a").getAttribute("href"),
      "/nhan-tin",
    );
    await photo("bempty");
    console.log("PASS empty, quick filter, back page");
    assert.deepEqual(errors, []);
    console.log("PASS nine and pagination");
  } catch (e) {
    console.log(e.message);
    if (p) console.log((await p.locator("body").innerText()).slice(0, 650));
    process.exitCode = 1;
  } finally {
    await browser?.close();
    web.kill();
  }
})();
