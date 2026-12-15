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
    base = "http://127.0.0.1:3491";
  const web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3491",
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

    const fill = (k, v) => p.locator("#" + k).fill(v);
    const shot = async (name) => {
      await wait(300);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow " + name,
      );
      if (process.env.FIT_SHOTS)
        await p.screenshot({
          path: path.join(process.env.FIT_SHOTS, "queue-" + name + ".png"),
        });
    };
    const item = await (
      await p.request.get(base + "/api/scholarships/lhu-2026-nu-sinh")
    ).json();
    for (let i = 0; i < 100; i++) {
      const data = {
        student_id: String(126000001 + i),
        email: "test" + i + "@example.test",
        full_name: [
          "Nguyễn Thị An",
          "Lê Thanh Bình",
          "Đặng Ngọc Mai",
          "Hoàng Thùy Linh",
          "Trần Minh Anh",
        ][i % 5],
        phone: "0901234567",
        gender: "Nữ",
        class_name: "26CT" + (1 + (i % 4)),
        faculty: "Công nghệ thông tin",
        major: "Công nghệ thông tin",
        cohort: "K26",
        consent: true,
        answers: { fit_track: "Chính quy", fit_reason: "Minh chứng kiểm thử" },
      };
      const r = await p.request.post(
        base + "/api/scholarships/" + item.id + "/applications",
        { multipart: { data: JSON.stringify(data) } },
      );
      assert(r.ok(), i + " " + (await r.text()));
    }
    console.log("PASS 100 submissions");
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto(base + "/admin");
    const [email, password] = fs
      .readFileSync(path.join(dir, "admin-local.txt"), "utf8")
      .trim()
      .split(/\r?\n/);
    await fill("email", email);
    await fill("password", password);
    await click("Đăng nhập");
    await p.getByRole("heading", { name: "Tổng quan" }).waitFor();

    await p.locator(".fit-recent").first().waitFor();
    assert.equal(await p.locator(".fit-recent").count(), 5);
    await shot("dashboard");
    for (const w of [390, 768]) {
      await p.setViewportSize({ width: w, height: 840 });
      await shot("dash" + w);
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.locator(".queue-stats a").last().click();
    await p.getByText("100 hồ sơ", { exact: true }).first().waitFor();
    await p.goto(base + "/admin/xet-duyet");
    const rows = p.locator(".fit-inbox tbody tr");
    const count = async (n) =>
      p.waitForFunction(
        (n) => document.querySelectorAll(".fit-inbox tbody tr").length === n,
        n,
      );
    await count(20);
    await shot("desktop");
    const size = p.getByLabel("Hồ sơ mỗi trang");
    for (let n of [50, 100, 10]) {
      await size.selectOption(String(n));
      await count(n);
    }
    await rows.last().getByRole("button").click();
    const dialog = p.locator("dialog.fit-review");
    await dialog.locator("#status").waitFor();
    await shot("drawer");
    await click("Hồ sơ sau");
    await dialog.getByText("11 / 100", { exact: true }).waitFor();
    await click("Hồ sơ trước");
    await dialog.getByText("10 / 100", { exact: true }).waitFor();
    await dialog.locator("#status").selectOption("REVIEWING");
    const confirmation = p.getByRole("alertdialog");
    p.on("dialog", async (d) => {
      errors.push("Native dialog: " + d.message());
      await d.dismiss();
    });
    await click("Hồ sơ trước");
    await confirmation.getByText("Bỏ thay đổi chưa lưu?").waitFor();
    await shot("discard");
    await p.keyboard.press("Escape");
    await confirmation.waitFor({ state: "hidden" });
    assert.equal(await dialog.locator("#status").inputValue(), "REVIEWING");
    await click("Lưu và xem tiếp");
    await dialog.getByText("11 / 100", { exact: true }).waitFor();
    await dialog.getByText("126000011", { exact: true }).waitFor();
    await click("Lưu kết quả");
    await dialog.waitFor({ state: "hidden" });
    await count(10);
    await click("Trang sau");
    await p.locator("td.serial").getByText("11", { exact: true }).waitFor();
    await click(/Bộ lọc/);
    await p.getByPlaceholder("Lọc lớp").fill("26CT2");
    await p.getByText(/25 hồ sơ chờ/).waitFor();
    await rows.first().getByRole("button").click();
    await dialog.locator("#status").waitFor();
    await dialog.locator("#status").selectOption("APPROVED");
    await click("Lưu và xem tiếp");
    await dialog.getByText("2 / 25", { exact: true }).waitFor();
    await dialog.locator("#status").waitFor();
    await p.keyboard.press("Escape");
    assert.equal(await p.getByPlaceholder("Lọc lớp").inputValue(), "26CT2");
    await count(10);
    const file = await p.request.get(
      base + (await p.getByText("Xuất Excel theo bộ lọc").getAttribute("href")),
    );
    const book = new (require("exceljs").Workbook)();
    await book.xlsx.load(await file.body());
    assert.equal(book.worksheets[0].rowCount, 25);
    await p.getByLabel("Chọn cả trang").check();
    await p.locator("#batch-status").selectOption("REVIEWING");
    let updates = 0;
    p.on("request", (request) => {
      if (request.url().endsWith("/bulk-status")) updates++;
    });
    await click("Cập nhật hàng loạt");
    await confirmation.getByText("Đang xét", { exact: true }).waitFor();
    await shot("confirm");
    assert(
      await confirmation
        .getByRole("button", { name: "Hủy" })
        .evaluate((el) => el === document.activeElement),
    );
    await confirmation.getByRole("button", { name: "Hủy" }).click();
    assert.equal(updates, 0);
    assert(await p.getByLabel("Chọn cả trang").isChecked());
    await click("Cập nhật hàng loạt");
    await p.setViewportSize({ width: 320, height: 650 });
    await shot("confirm-mobile");
    assert(await confirmation.evaluate((d) => d.scrollWidth <= d.clientWidth));
    await confirmation
      .getByRole("button", { name: "Cập nhật 10 hồ sơ" })
      .click();
    await p.getByText(/Đã cập nhật 10/).waitFor();
    assert.equal(updates, 1);
    for (const width of [1024, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 850 });
      await p.evaluate(() => window.scrollTo(0, 0));
      await shot("mobile" + width);
      if (width === 390) {
        await rows.first().scrollIntoViewIfNeeded();
        await shot("cards");
      }
    }
    await rows.first().getByRole("button").click();
    await dialog.locator("#status").waitFor();
    await shot("narrow");
    assert(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth));
    await p.goto(base + "/admin/xet-duyet?scholarship=" + item.id);
    await click("Công bố kết quả");
    await confirmation.getByText("Email sẽ xếp hàng").waitFor();
    await confirmation.getByRole("button", { name: "Hủy" }).click();
    await p.goto(base + "/admin/hoc-bong/" + item.id);
    await click("Xóa mềm");
    await confirmation.getByText("Xóa học bổng?", { exact: true }).waitFor();
    await p.keyboard.press("Escape");
    await confirmation.waitFor({ state: "hidden" });
    assert(
      (await p.request.get(base + "/api/scholarships/lhu-2026-nu-sinh")).ok(),
    );
    console.log(
      "PASS confirmation: Escape, cancel, accept, publish and delete cancellation",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS paging, filtering, drawer, unsaved changes, XLSX, bulk, responsive",
    );
  } catch (e) {
    console.log(e.stack);
    if (p) console.log((await p.locator("body").innerText()).slice(0, 650));
    process.exitCode = 1;
  } finally {
    await browser?.close();
    web.kill();
  }
})();
