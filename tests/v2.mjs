import EmbeddedPostgres from "embedded-postgres";
import { SMTPServer } from "smtp-server";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { mkdtemp, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const root = process.cwd(),
  reqmod = createRequire(path.resolve("package.json")),
  pw = randomBytes(20).toString("hex"),
  port = 3421;
const databaseDir = await mkdtemp(path.join(tmpdir(), "fit-pg-"));
const pg = new EmbeddedPostgres({
  databaseDir,
  user: "fit",
  password: pw,
  port: 15582,
  persistent: false,
  onLog: () => {},
  onError: console.error,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});
const letters = [];
const smtp = new SMTPServer({
  disabledCommands: ["AUTH", "STARTTLS"],
  authOptional: true,
  onRcptTo(addr, session, cb) {
    cb(addr.address === "bad@example.test" ? new Error("rejected") : undefined);
  },
  onData(stream, session, cb) {
    let text = "";
    stream.on("data", (c) => (text += c));
    stream.on("end", () => {
      letters.push(text);
      cb();
    });
  },
});
let web,
  started = false;
const logs = [];
const base = "http://127.0.0.1:" + port;
const pdf = () =>
  new Blob(["%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"], {
    type: "application/pdf",
  });
try {
  await pg.initialise();
  await pg.start();
  started = true;
  await pg.createDatabase("fit_test");
  await new Promise((r) => smtp.listen(15483, "127.0.0.1", r));
  web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      cwd: root,
      windowsHide: true,
      env: {
        ...process.env,
        DATABASE_URL: "postgresql://fit:" + pw + "@127.0.0.1:15582/fit_test",
        MAIL_JOB_SECRET: pw,
        GEMINI_API_KEY: "",
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: "15483",
        SMTP_FROM: "fit@example.test",
        ADMIN_EMAIL: "admin@example.test",
        ADMIN_PASSWORD: pw,
        APP_URL: base,
        TRUST_PROXY_IP_HEADER: "x-real-ip",
      },
    },
  );
  web.stderr.on("data", (x) => logs.push(String(x)));
  web.stdout.on("data", (x) => logs.push(String(x)));
  let ok = false;
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + "/api/meta")).ok) {
        ok = true;
        break;
      }
    } catch {}
    await wait(500);
  }
  assert(ok, logs.join(""));
  let cookie = "",
    bucket = "one";
  async function call(url, method = "GET", data, expect = 200, admin = true) {
    const form = data instanceof FormData;
    const r = await fetch(base + "/api/" + url, {
      method,
      headers: {
        ...(admin && cookie ? { cookie } : {}),
        "x-real-ip": bucket,
        ...(data && !form ? { "content-type": "application/json" } : {}),
      },
      body: data ? (form ? data : JSON.stringify(data)) : undefined,
    });
    if (r.status !== expect)
      throw Error(
        url +
          " expected " +
          expect +
          " got " +
          r.status +
          " " +
          (await r.text()),
      );
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return r;
  }
  await call("admin/dashboard", "GET", undefined, 401, false);
  await call("admin/auth/login", "POST", {
    email: "admin@example.test",
    password: pw,
  });
  const s = {
    title: "Integration scholarship",
    category: "THANH_TICH",
    year: "2026-2027",
    publication: "PUBLISHED",
    open_at: new Date(Date.now() - 1e6),
    deadline_at: new Date(Date.now() + 86400000),
    amount_value: 5000000,
    quota: 2,
    max_applications: 2,
    form_config: {
      gpa: { show: true, required: true },
      files: { show: true, required: true, max_files: 1 },
    },
    questions: [
      { id: "essay", type: "TEXT", label: "Motivation", required: true },
    ],
    majors: [],
    cohorts: [],
  };
  const get = async (...args) => (await call(...args)).json();
  const client = new (reqmod("pg").Client)({
    connectionString: "postgresql://fit:" + pw + "@127.0.0.1:15582/fit_test",
  });
  await client.connect();
  try {
    await call(
      "subscribe",
      "POST",
      { email: "notify@example.test", category_codes: ["THANH_TICH"] },
      400,
    );
    await call("subscribe", "POST", {
      consent: true,
      email: "notify@example.test",
      category_codes: ["THANH_TICH"],
    });
    const waitMail = async (n) => {
      for (let i = 0; i < 100 && letters.length < n; i++) await wait(150);
      assert.equal(letters.length, n);
    };
    await waitMail(1);
    const code = letters[0]
      .replace(/=\r?\n/g, "")
      .match(/xac-nhan=(?:3D)?([a-f0-9]{64})/)?.[1];
    assert(code, "missing confirmation");
    await call("subscribe", "POST", { confirm: code });
    await call("subscribe", "POST", { confirm: code }, 400);
    const baseS = {
      ...s,
      cycle: "HANG_NAM",
      expected_month: ((new Date().getMonth() + 1) % 12) + 1,
      form_config: { gpa: { show: true, min: 3.2 } },
      majors: ["CNTT"],
      cohorts: ["K23"],
    };
    for (const days of [7, 30, 60])
      await call("admin/scholarships", "POST", {
        ...baseS,
        title: "Deadline " + days,
        deadline_at: new Date(Date.now() + days * 86400000),
      });
    await call("admin/scholarships", "POST", {
      ...baseS,
      category: "NOI_BO",
      title: "Other group",
      cycle: "MOT_LAN",
    });
    await waitMail(4);
    const job = async () => {
      const r = await fetch(base + "/api/jobs/mail", {
        method: "POST",
        headers: { authorization: "Bearer " + pw },
      });
      assert.equal(r.status, 200);
    };
    await Promise.all([job(), job()]);
    await job();
    await waitMail(7);
    const stats = await get("admin/reminders");
    assert.equal(
      stats.logs.filter((x) => x.milestone_days && x.sent_count === 1).length,
      3,
    );
    const token = (
      await client.query("SELECT unsubscribe_token FROM subscribers")
    ).rows[0].unsubscribe_token;
    await call("subscribe", "POST", { unsubscribe: token });
    await call("admin/scholarships", "POST", {
      ...baseS,
      title: "After unsubscribe",
      cycle: "MOT_LAN",
    });
    await wait(450);
    assert.equal(letters.length, 7);
    console.log(
      "PASS subscription, category isolation, 60/30/7, concurrent job deduplication and unsubscribe",
    );
    const calendar = await get("calendar?year=" + new Date().getFullYear());
    assert.equal(calendar.forecast.length, 3);
    assert.equal(calendar.events.length, 5);
    const profile = {
      major: "CNTT",
      cohort: "K23",
      gpa: "3.25",
      categories: ["THANH_TICH"],
    };
    assert.equal((await get("recommendations", "POST", profile)).length, 5);
    assert.equal(
      (await get("recommendations", "POST", { ...profile, gpa: 2 })).length,
      0,
    );
    const notice = new FormData();
    notice.set(
      "text",
      "Tên học bổng: Tài năng\nĐơn vị tài trợ: FIT\nGiá trị: 5.000.000 VNĐ\nSố suất: 12\nĐiều kiện: GPA cao\nHồ sơ: Bảng điểm\nNgày mở: 01/03/2027 08:00\nHạn nộp: 21/03/2027 17:00",
    );
    const result = await get("admin/extract", "POST", notice);
    assert.equal(Object.keys(result.data).length, 8);
    assert.equal(result.data.deadline_at, "2027-03-21T17:00");
    assert.equal(result.data.amount_value, "5000000");
    console.log("PASS calendar, forecast, rule ranking and 8 notice fields");
    function resource(v, withPdf = false) {
      const f = new FormData();
      f.set("data", JSON.stringify(v));
      if (withPdf) f.set("file", pdf(), "sample.pdf");
      return f;
    }
    const sample = {
      kind: "SAMPLE",
      title: "Test sample",
      category: "NOI_BO",
      year: "2026",
      description: "Test",
      cleared: true,
      published: false,
    };
    await call("admin/resources", "POST", resource(sample, true), 401, false);
    const item = await get("admin/resources", "POST", resource(sample, true));
    await call("resources/" + item.id, "GET", undefined, 404, false);
    await call(
      "admin/resources",
      "POST",
      resource({ ...sample, id: item.id, published: true }),
    );
    await call("resources/" + item.id);
    for (const kind of ["GRANT", "RESEARCH"])
      await call(
        "admin/resources",
        "POST",
        resource({
          kind,
          title: kind,
          description: "Guidance",
          deadline: "2027-04-01",
          sponsor: "FIT",
          link: "https://lhu.edu.vn/",
          published: true,
        }),
      );
    assert.equal((await get("resources")).length, 3);
    console.log(
      "PASS private draft, publication, download and both faculty types",
    );
    await call("recommendations", "POST", { ...profile, gpa: null }, 400);
    await call(
      "recommendations",
      "POST",
      { ...profile, major: "UNKNOWN" },
      400,
    );
    assert.equal(
      (
        await get("recommendations", "POST", {
          ...profile,
          major: "Công nghệ thông tin",
        })
      ).length,
      5,
    );
    assert.equal(
      (await get("recommendations", "POST", { ...profile, major: "KT" }))
        .length,
      0,
    );
    assert.equal(
      (await get("recommendations", "POST", { ...profile, cohort: "K24" }))
        .length,
      0,
    );
    const invalidDate = new FormData();
    invalidDate.set("text", "Tên học bổng: FIT\nHạn nộp: 31/02/2027 17:00");
    assert.equal(
      (await get("admin/extract", "POST", invalidDate)).data.deadline_at,
      undefined,
    );
    await call(
      "admin/resources",
      "POST",
      resource({ ...sample, cleared: "false" }, true),
      400,
    );
    await call(
      "admin/resources",
      "POST",
      resource({ ...sample, year: "abc" }, true),
      400,
    );
    await call(
      "admin/resources",
      "POST",
      resource({ ...sample, category: "XYZ" }, true),
      400,
    );
    await call(
      "admin/resources",
      "POST",
      resource({ ...sample, id: item.id, published: false }),
    );
    await call("resources/" + item.id, "GET", undefined, 404, false);
    await call("subscribe", "POST", {
      consent: true,
      email: "bad@example.test",
      category_codes: ["NOI_BO"],
    });
    await call("subscribe", "POST", {
      consent: true,
      email: "good@example.test",
      category_codes: ["THANH_TICH"],
    });
    await waitMail(8);
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::int AS n FROM outbox WHERE recipient='bad@example.test' AND retry_at IS NOT NULL AND sent_at IS NULL",
        )
      ).rows[0].n,
      1,
    );
    const confirmLast = async () => {
      const t = letters
        .at(-1)
        .replace(/=\r?\n/g, "")
        .match(/xac-nhan=(?:3D)?([a-f0-9]{64})/)?.[1];
      assert(t);
      await call("subscribe", "POST", { confirm: t });
    };
    await confirmLast();
    const before = (
      await client.query(
        "SELECT * FROM subscribers WHERE email='good@example.test'",
      )
    ).rows[0];
    await call("subscribe", "POST", {
      consent: true,
      email: before.email,
      category_codes: ["THANH_TICH", "NOI_BO"],
    });
    await waitMail(9);
    await client.query(
      "INSERT INTO outbox(recipient,subject,body,subscriber_id,scholarship_id,milestone_days,retry_at) SELECT $1,'test','test',$2,id,0,now()+interval '1 hour' FROM scholarships WHERE title='Deadline 7'",
      [before.email, before.id],
    );
    await confirmLast();
    assert.equal(
      (
        await client.query(
          "SELECT unsubscribe_token FROM subscribers WHERE id=$1",
          [before.id],
        )
      ).rows[0].unsubscribe_token,
      before.unsubscribe_token,
    );
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::int AS n FROM outbox WHERE subscriber_id=$1 AND scholarship_id IS NOT NULL",
          [before.id],
        )
      ).rows[0].n,
      1,
    );
    await client.query(
      "UPDATE outbox SET retry_at=NULL,milestone_days=30 WHERE subscriber_id=$1 AND scholarship_id IS NOT NULL",
      [before.id],
    );
    await job();
    assert.equal(letters.length, 9);
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::int AS n FROM outbox WHERE subscriber_id=$1 AND scholarship_id IS NOT NULL",
          [before.id],
        )
      ).rows[0].n,
      0,
    );
    await call("subscribe", "POST", { unsubscribe: before.unsubscribe_token });
    const editor = {
      name: "Test Editor",
      role: "EDITOR",
      email: "edit@example.test",
      password: pw,
      createOnly: true,
    };
    await call("admin/admins", "POST", editor);
    await call("admin/admins", "POST", { ...editor, role: "ADMIN" }, 409);
    assert.equal(
      (await get("admin/admins")).find((a) => a.email === editor.email).role,
      "EDITOR",
    );
    const catalog = {
      kind: "class",
      code: "TEST01",
      name: "Original",
      createOnly: true,
    };
    await call("admin/catalogs", "POST", catalog);
    await call(
      "admin/catalogs",
      "POST",
      { ...catalog, name: "Duplicate" },
      409,
    );
    assert.equal(
      (await get("admin/catalogs")).find((c) => c.code === catalog.code).name,
      "Original",
    );
    console.log("PASS duplicate account and catalog protection");
    await client.query(
      "UPDATE subscribers SET expires=now()-interval '1 minute' WHERE email='bad@example.test'",
    );
    await job();
    assert.equal(
      (
        await client.query(
          "SELECT id FROM subscribers WHERE email='bad@example.test'",
        )
      ).rowCount,
      0,
    );
    // Three previous public rounds, including a later year with a different month.
    let parent = null;
    for (const [year, month] of [
      [2021, "03"],
      [2022, "03"],
      [2023, "04"],
    ]) {
      const result = await client.query(
        "INSERT INTO scholarships(slug,title,category,year,publication,open_at,deadline_at,cloned_from,data) VALUES($1,$2,'NOI_BO',$3,'PUBLISHED',$4,$5,$6,$7) RETURNING id",
        [
          "history-" + year,
          "History " + year,
          year + "-" + (year + 1),
          year + "-" + month + "-12T12:00+07:00",
          year + "-" + month + "-20T12:00+07:00",
          parent,
          { cycle: "HANG_NAM" },
        ],
      );
      parent = result.rows[0].id;
    }
    const forecasts = async () =>
      (await get("calendar?year=2023")).forecast.filter((x) =>
        x.title.startsWith("History "),
      );
    assert.deepEqual(
      (await forecasts()).map((x) => [x.title, x.history, x.month]),
      [["History 2023", 3, 3]],
    );
    await client.query("UPDATE scholarships SET data=$1 WHERE id=$2", [
      { cycle: "HOC_KY", expected_month: 5 },
      parent,
    ]);
    assert.deepEqual(
      (await forecasts()).map((x) => x.month).sort((a, b) => a - b),
      [5, 11],
    );
    await client.query("UPDATE scholarships SET data=$1 WHERE id=$2", [
      { cycle: "MOT_LAN" },
      parent,
    ]);
    assert.equal((await forecasts()).length, 0);
    console.log(
      "PASS expired registrations, clone history, semester and one-time forecasts",
    );
    console.log(
      "PASS SMTP rejection isolation, stale reminder, group update, hidden files, calendar dates and profile validation",
    );
    {
      // Vietnam midnight separates the seven calendar dates shown on the dashboard.
      const inserted = await client.query(
        `INSERT INTO applications(scholarship_id,student_id,email,code,token,data,created_at)
       SELECT $1, 'qa-' || n, 'qa@example.test', 'QA-' || n, 'test-' || n, '{}',
       (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '6 days'
        + n * interval '1 second') AT TIME ZONE 'Asia/Ho_Chi_Minh'
       FROM generate_series(-1,0) n RETURNING id,updated_at`,
        [parent],
      );
      const stats = await get("admin/dashboard?academic_year=2023-2024");
      assert.equal(stats.new7, 1);
      await call("admin/applications", "GET", undefined, 401, false);
      await call("admin/applications?status=bad", "GET", undefined, 400);
      const queueUrl =
        "admin/applications?year=2023-2024&scholarship=" + parent;
      const waiting = await get(queueUrl + "&status=pending&order=oldest");
      assert.equal(waiting.total, 2);
      assert.equal(waiting.rows[0].id, inserted.rows[0].id);
      assert.equal(stats.recent[0].id, inserted.rows[1].id);
      assert(!("token" in waiting.rows[0]));
      assert.equal((await get(queueUrl + "&q=qa-0")).total, 1);
      assert.equal((await get(queueUrl + "&class=missing")).total, 0);
      assert.equal((await get("admin/application-count")).received, 2);
      assert.equal(
        stats.days.slice(-7).reduce((sum, day) => sum + day.count, 0),
        stats.new7,
      );
      const ids = inserted.rows.map((row) => row.id);
      const versions = Object.fromEntries(
        inserted.rows.map((row) => [row.id, row.updated_at]),
      );
      const batch = { ids, versions, status: "APPROVED", notify: false };
      await call("admin/applications/" + ids[1] + "/status", "PATCH", {
        status: "REVIEWING",
        notify: false,
      });
      await call("admin/applications/bulk-status", "PATCH", batch, 409);
      const latest = await get(
        "admin/scholarships/" + parent + "/applications",
      );
      assert.equal(latest.find((row) => row.id === ids[0]).status, "RECEIVED");
      const changed = latest.find((row) => row.id === ids[1]);
      assert.equal(changed.status, "REVIEWING");
      versions[changed.id] = changed.updated_at;
      await call("admin/applications/bulk-status", "PATCH", batch);
      assert.equal(
        (await get("admin/dashboard?academic_year=2023-2024")).awarded,
        2,
      );
      assert.equal((await get(queueUrl + "&status=pending")).total, 0);
      assert.equal((await get("admin/application-count")).received, 0);
      await call("admin/settings/verify-mail", "POST", {});
      const endpoint = "admin/results/" + parent;
      const lookup = async () =>
        (
          await get(
            "applications/lookup",
            "POST",
            { student_id: "qa-0", email: "qa@example.test" },
            200,
            false,
          )
        )[0];
      await call(endpoint, "GET", undefined, 401, false);
      const review = await get(endpoint);
      assert.equal(review.pending, 2);
      assert.equal(review.emails, 0);
      assert.equal((await lookup()).status, "REVIEWING");
      await call("admin/applications/" + ids[1] + "/status", "PATCH", {
        status: "REJECTED",
        note_to_student: "Missing grade",
        note_internal: "PRIVATE",
        notify: true,
      });
      assert(!JSON.stringify(await lookup()).includes("Missing grade"));
      await call(endpoint, "POST", { version: review.version }, 409);
      const publish = await get(endpoint);
      assert.equal(publish.emails, 1);
      const beforeRelease = letters.length;
      await call(endpoint, "POST", { version: publish.version });
      await call(endpoint, "POST", { version: publish.version }, 409);
      const publicResult = await lookup();
      assert.equal(publicResult.status, "REJECTED");
      assert.equal(publicResult.note_to_student, "Missing grade");
      assert(!JSON.stringify(publicResult).includes("PRIVATE"));
      assert.deepEqual(
        publicResult.history.map((e) => e.status),
        ["REVIEWING", "REJECTED"],
      );
      await waitMail(beforeRelease + 1);
      assert.match(letters.at(-1), /Content-Type: text\/html/i);
      assert.match(letters.at(-1), /Content-ID: <lhu-logo>/i);
      const sent = (await get("admin/outbox")).find(
        (m) => m.event_id && m.recipient === "qa@example.test",
      );
      assert.equal(sent.channel, "smtp");
      assert(sent.sent_at);
      await call("admin/outbox/" + sent.id + "/retry", "POST", {});
      await waitMail(beforeRelease + 2);
      await call("admin/outbox/" + sent.id + "/retry", "POST", {}, 409);
      await call("admin/applications/" + ids[1] + "/status", "PATCH", {
        status: "APPROVED",
        note_to_student: "Changed",
        notify: false,
      });
      assert.equal((await lookup()).status, "REJECTED");
      await call(endpoint, "POST", { version: (await get(endpoint)).version });
      assert.equal((await lookup()).status, "APPROVED");
      console.log(
        "PASS hidden drafts, stale publication, correction, private notes, history, SMTP HTML, resend",
      );
      await client.query(
        "INSERT INTO applications(scholarship_id,student_id,email,code,token,data,status) SELECT $1,'bulk-'||n,'qa@example.test','bulk-'||n,'test-bulk-'||n,'{}','REJECTED' FROM generate_series(1,21) n",
        [parent],
      );
      const last = await get(queueUrl + "&status=REJECTED&page=2");
      assert.equal(last.page, 2);
      assert.equal(last.rows.length, 1);
      assert.equal(
        (await get("admin/dashboard?academic_year=2023-2024")).rejected,
        21,
      );
      console.log(
        "PASS central applications, search, status counts, access, pages",
      );
      console.log(
        "PASS calendar week boundary and concurrent bulk review rollback",
      );
    }
    {
      await call("admin/settings", "PUT", { daily_summary: true });
      await Promise.all([job(), job()]);
      const sentSummary = await client.query(
        "SELECT subject,sent_at FROM outbox WHERE subject LIKE 'Tổng hợp hồ sơ ngày %'",
      );
      if (new Date(Date.now() + 7 * 3600000).getUTCHours() >= 8) {
        assert.equal(sentSummary.rowCount, 1);
        assert(sentSummary.rows[0].sent_at);
      } else assert.equal(sentSummary.rowCount, 0);
      const program = await get("admin/scholarships", "POST", {
        ...s,
        title: "QA validation",
        year: "2030-2031",
      });
      const endpoint = "scholarships/" + program.id + "/applications";
      const student = {
        student_id: "123000956",
        full_name: "test an",
        faculty: "Công nghệ thông tin",
        email: "student@example.test",
        phone: "0900000000",
        class_name: "23AI111",
        major: "Công nghệ thông tin",
        cohort: "K23",
        gpa: "3.6",
        consent: true,
        answers: { essay: "ABC" },
      };
      const apply = async (data, expect, file = pdf()) => {
        const form = new FormData();
        form.set("data", JSON.stringify(data));
        form.set("files", file, "test.pdf");
        return get(endpoint, "POST", form, expect, false);
      };
      bucket = "192.0.2.11";
      await apply({ ...student, student_id: "123" }, 400);
      await apply({ ...student, consent: false }, 400);
      await apply({ ...student, gpa: "4.1" }, 400);
      await apply(student, 400, new Blob(["not a document"]));
      await apply(
        student,
        400,
        new Blob([pdf(), new Uint8Array(5 * 1024 * 1024)]),
      );
      await apply(student, 429);
      bucket = "192.0.2.12";
      const accepted = await apply(student, 200);
      assert(accepted.code);
      assert.equal(
        (await apply(student, 409)).error.code,
        "DUPLICATE_APPLICATION",
      );
      await apply({ ...student, student_id: "123000957" }, 200);
      await apply({ ...student, student_id: "123000958" }, 400);
      for (
        let i = 0;
        i < 100 &&
        !letters.some((l) => l.replace(/=\r?\n/g, "").includes(accepted.code));
        i++
      )
        await wait(100);
      const confirmation = letters
        .map((l) => l.replace(/=\r?\n/g, ""))
        .find((l) => l.includes(accepted.code));
      assert(confirmation?.includes("/tra-cuu"));
      const token = confirmation.match(/sua-don\/([a-zA-Z0-9_-]+)/)[1];
      const link = "applications/edit/" + token;
      assert.equal(
        (await get(link, "GET", undefined, 200, false)).data.full_name,
        "Test An",
      );
      const edit = new FormData();
      edit.set("data", JSON.stringify({ ...student, class_name: "23AI222" }));
      await call(link, "PUT", edit, 200, false);
      assert.equal(
        (await get(link, "GET", undefined, 200, false)).data.class_name,
        "23AI222",
      );
      await client.query(
        "UPDATE scholarships SET deadline_at=now()-interval '1 second' WHERE id=$1",
        [program.id],
      );
      await call(link, "GET", undefined, 410, false);
      await call(link, "PUT", edit, 400, false);
      if (process.env.FIT_BENCHMARK === "1") {
        const target = await get("admin/scholarships", "POST", {
          ...s,
          title: "QA 500",
          year: "2031-2032",
          max_applications: 500,
        });
        const start = Date.now();
        let cursor = 0;
        await Promise.all(
          Array.from({ length: 6 }, async () => {
            while (cursor < 500) {
              const i = cursor++;
              const form = new FormData();
              form.set(
                "data",
                JSON.stringify({
                  ...student,
                  student_id: String(128000000 + i),
                  email: "qa-load-" + i + "@example.test",
                }),
              );
              form.set("files", pdf(), "sample.pdf");
              const res = await fetch(
                base + "/api/scholarships/" + target.id + "/applications",
                {
                  method: "POST",
                  headers: {
                    "x-real-ip":
                      "192.0." + Math.floor(i / 250) + "." + (1 + (i % 250)),
                  },
                  body: form,
                },
              );
              assert.equal(res.status, 200);
              assert((await res.json()).code);
            }
          }),
        );
        const stats = await get("admin/dashboard?academic_year=2031-2032");
        assert.equal(stats.persons, 500);
        assert.equal(stats.total, 500);
        console.log(
          "PASS 500 unique submissions and attachments in ms:",
          Date.now() - start,
        );
      }
      console.log(
        "PASS daily summary, validation, CAPTCHA-independent IP limit, duplicates, capacity, confirmation and edit deadline",
      );
    }
  } finally {
    await client.end();
  }
} catch (e) {
  console.error(logs.slice(-3));
  throw e;
} finally {
  if (web) web.kill();
  if (started) {
    smtp.close();
    try {
      await pg.stop();
    } catch (error) {
      // Windows can briefly retain a handle to the empty directory after shutdown.
      if (error.code !== "EBUSY" || error.path !== databaseDir) throw error;
      for (let attempt = 0; ; attempt++) {
        await wait(300);
        try {
          await rmdir(databaseDir);
          break;
        } catch (retry) {
          if (retry.code === "ENOENT") break;
          if (retry.code !== "EBUSY" || attempt >= 9) throw retry;
        }
      }
    }
  }
}
