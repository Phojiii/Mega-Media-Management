import { sample } from "./fixture.js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
process.env.PORT = "0";
delete process.env.ORIGIN;
process.env.NODE_ENV = "test";
await import("./demo.js");
const { server } = await import("./server.js");
const { db } = await import("./db.js");
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
async function login(name) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 970 } });
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:" + server.address().port);
  await p.fill("[name=email]", name + "@demo.test");
  await p.fill("[name=password]", "DemoOnly-2026!");
  await p.click("button.primary");
  await p.waitForSelector(".stats");
  return p;
}
const click = (p, label) =>
  p.getByRole("button", { name: label, exact: true }).first().click();
async function confirm(p, label, comment) {
  await click(p, label);
  if (comment) await p.fill(".overlay textarea", comment);
  await click(p, "Confirm");
  await p.waitForSelector(".overlay", { state: "detached" });
}
try {
  const admin = await login("admin");
  for (const width of [1440, 1280, 1024, 768, 390]) {
    await admin.setViewportSize({ width, height: 920 });
    assert.equal(
      await admin.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await admin.setViewportSize({ width: 1440, height: 970 });
  for (const btn of await admin.locator("aside>button").all())
    await btn.click();
  const dev = await login("dev");

  await dev.click(".heading .primary");
  await dev.setInputFiles("[type=file]", {
    name: "animation.svga",
    mimeType: "application/octet-stream",
    buffer: await sample(),
  });
  await dev.waitForFunction(
    () => document.querySelector("canvas")?.height === 300,
  );
  await dev.setInputFiles("[type=file]", {
    name: "image.png",
    mimeType: "image/png",
    buffer: await admin.screenshot({
      clip: { x: 0, y: 0, width: 300, height: 300 },
    }),
  });
  await dev.fill("[name=title]", "Browser workflow");
  await dev.selectOption("[name=app]", "Mizvo Live");
  await dev.selectOption("[name=category]", "Seat");
  await click(dev, "Save draft");
  await confirm(dev, "Submit for approval");
  const review = await login("review");
  await review.getByText("Browser workflow", { exact: true }).first().click();
  await confirm(review, "Reject", "Needs new title");
  await dev.reload();
  await dev.click("aside>button:nth-of-type(2)");
  await dev.getByText("Browser workflow", { exact: true }).first().click();
  await click(dev, "New version");
  await dev.fill("[name=title]", "Revised browser workflow");
  await click(dev, "Save draft");
  await confirm(dev, "Submit for approval");
  await review.reload();
  await review
    .getByText("Revised browser workflow", { exact: true })
    .first()
    .click();
  await confirm(review, "Approve");
  await dev.reload();
  await dev
    .getByText("Revised browser workflow", { exact: true })
    .first()
    .click();
  await confirm(dev, "Start deployment");
  const download = dev.waitForEvent("download");
  await click(dev, "Release file");
  assert.match((await download).suggestedFilename(), /Mizvo Live-41-v2.png/);
  await confirm(dev, "Confirm publication", "Manual QA receipt");
  await dev
    .locator("section .badge")
    .first()
    .getByText("Published")
    .or(dev.locator("section .badge").first().filter({ hasText: "Published" }))
    .waitFor();
  await dev.locator("aside>button").filter({ hasText: "Upload media" }).click();
  await dev.setInputFiles("[type=file]", {
    name: "animation.svga",
    mimeType: "application/octet-stream",
    buffer: await sample(),
  });
  await dev.fill("[name=title]", "Animation QA");
  await dev.selectOption("[name=app]", "Mega Live");
  await dev.selectOption("[name=category]", "Room Frame - HOT");
  await click(dev, "Save draft");
  await dev.getByText(/This file is 300/).waitFor();
  await dev.selectOption("[name=category]", "Frame");
  await click(dev, "Save draft");
  await dev.locator("h1").filter({ hasText: "Media details" }).waitFor();
  await dev.waitForFunction(
    () => document.querySelector("canvas")?.height === 300,
  );
  assert.deepEqual(errors, []);
  console.log("Responsive layout and browser workflow passed");
} catch (e) {
  for (const ctx of browser.contexts())
    for (const p of ctx.pages())
      console.log(
        await p.locator(".error").allTextContents(),
        await p.locator("h1").allTextContents(),
      );
  console.log(errors);
  throw e;
} finally {
  await browser.close();
  server.close();
  db.close();
  rmSync(process.env.DATA_DIR, { recursive: true });
}
