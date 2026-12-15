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
    base = "http://127.0.0.1:3488";
  const web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3488",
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
    p = await browser.newPage({ deviceScaleFactor:0.6,viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(20000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const click = async (name) =>
      p.getByRole("button", { name }).first().click();
    const fill = async (k, v) => p.locator("#" + k).fill(v);

const snap=async (url,sel,name)=>{
await p.goto(base+url);await p.locator(sel).first().waitFor();await wait(450);
for(const width of [1440,390,768]){
await p.setViewportSize({width,height:900});await wait(300);
if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))console.log('overflow',width,url)
const dots=await p.evaluate(()=>document.body.innerText.split('\n').filter(x=>x.includes('·')).length)
if(dots)console.log("dots",name,width,dots)
await p.screenshot({path:'.lhu-review/'+process.argv[2]+name+width+'.png',scale:'device'})}}
await snap('/','.bd-pin','board')
await p.locator('.bd-pin').first().click();await p.locator('.bd-paper .fit-docs').waitFor()
await p.screenshot({path:'.lhu-review/'+process.argv[2]+'paper.png'})
await p.keyboard.press('Escape')
await snap('/hoc-bong','.student-list .card','list')
await snap('/hoc-bong/lhu-2026-nu-sinh','.detailgrid','detail')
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

await p.goto(base+'/admin')
    const [email, password] = fs
      .readFileSync(path.join(dir, "admin-local.txt"), "utf8")
      .trim()
      .split(/\r?\n/);
await fill("email",email);await fill("password",password);await click("Đăng nhập");await p.getByRole("heading",{name:"Tổng quan"}).waitFor();
await snap('/admin','.fit-box','overview')
await snap('/admin/hoc-bong','.fit-program','catalog')
await snap('/admin/ho-so','h1','queue')

await p.setViewportSize({width:390,height:844})
await click("Mở menu quản trị")
await p.locator('dialog[open] a[href="/admin"]').first().click()
await p.locator('dialog[open]').waitFor({state:"hidden"})
await p.locator('.fit-recent button').first().click()
await p.locator('dialog.fit-review[open]').waitFor()
await p.keyboard.press('Escape')
await p.locator('dialog.fit-review[open]').waitFor({state:'hidden'})
await p.locator('.fit-counts a').first().click()
await p.waitForURL('**/admin/xet-duyet?**')
await p.locator('.fit-inbox tbody tr').first().waitFor()
assert.deepEqual(errors,[])
console.log('PASS mobile admin navigation, review, queue')

  } catch (e) {
    console.log(e.message);
    if (p) console.log((await p.locator("body").innerText()).slice(0, 650));
    process.exitCode = 1;
  } finally {
    await browser?.close();
    web.kill();
  }
})();
