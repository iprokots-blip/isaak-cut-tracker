// Serve the repository on localhost:8040, then run node tests/diary.cjs with Playwright and Chromium installed.
const { chromium } = require("playwright"),
  assert = require("node:assert"),
  z = require("node:zlib");
(async () => {
  const b = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const p = await b.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
    let data = {
        settings: { startWeight: 80, goalWeight: 70, goalDate: "2027-10-10" },
        foods: [
          {
            id: "test",
            name: "Apple",
            serving: "one",
            calories: 100,
            protein: 2,
            carbs: 20,
            fat: 1,
          },
        ],
        logs: [],
        activities: {},
        weights: {},
      },
      rev = 1,
      refresh = 0,
      conflict = false;
    await p.route("https://*.supabase.co/**", (r) => {
      let url = r.request().url(),
        json;
      if (url.includes("token?")) {
        refresh++;
        json = {
          access_token: "new",
          refresh_token: "r2",
          user: { id: "X" },
          expires_in: 3600,
        };
      } else if (url.includes("/user")) {
        if (r.request().headers().authorization === "Bearer expired")
          return r.fulfill({ status: 401, json: {} });
        json = { id: "X" };
      } else if (url.includes("app_seed"))
        json = [
          { content: z.gzipSync(JSON.stringify(data)).toString("base64") },
        ];
      else if (r.request().method() === "PATCH") {
        if (conflict) {
          conflict = false;
          rev++;
          json = [];
        } else {
          data = r.request().postDataJSON().state;
          json = [{ updated_at: ++rev }];
        }
      } else json = [{ state: data, logs: data.logs, updated_at: rev }];
      return r.fulfill({ json });
    });
    await p.goto("http://localhost:8040");
    await p.waitForTimeout(10500);
    await p.evaluate(() => {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          access_token: "a",
          refresh_token: "r",
          expires_at: Date.now() / 1000 + 3500,
          user: { id: "X" },
        }),
      );
      return boot();
    });
    await p.waitForTimeout(700);
    console.log(
      await p.locator("#amsg").innerText(),
      await p.locator("#sync").textContent(),
    );
    assert.equal(await p.locator(".goal-state").count(), 4);
    assert.equal(refresh, 0);
    const date = await p.inputValue("#date");
    data.logs.push({ id: "remote", date, calories: 50, foodName: "Other" });
    conflict = true;
    p.on("dialog", (d) => d.accept("1.5"));
    await p.evaluate(() => addFood("test"));
    await p.waitForTimeout(2100);
    assert.equal(await p.evaluate(() => totals(state.selectedDate).k), 200);
    await p.evaluate(() => {
      addFood("test");
      session.access_token = "expired";
      storeSession(session);
    });
    await p.reload();
    await p.waitForTimeout(800);
    assert.equal(refresh, 1);
    assert.equal(await p.evaluate(() => totals(state.selectedDate).k), 350);
    await p.evaluate(() => delLog("remote"));
    await p.waitForTimeout(500);
    assert.equal(data.logs.filter((x) => x.date === date).length, 2);
    assert.deepEqual(errors, []);
    assert.equal(await p.locator(".goal-state").count(), 4);
    for (let width of [1280, 375]) {
      await p.setViewportSize({ width, height: 840 });
      assert(
        await p
          .locator("#kpis .kpi")
          .evaluateAll((a) => a.every((x) => x.scrollWidth <= x.clientWidth)),
      );
    }
  } finally {
    await b.close();
  }
})();
