import { test, expect, type Download, type Page } from "@playwright/test";
import fs from "node:fs";

/**
 * Independent verification spec — covers the APP_SPEC.md success checks not
 * already exercised by app.spec.ts:
 *  - edit one stop's location and regenerate (weekly-refresh differentiator)
 *  - 7 stops including a 40+ char location render both PNGs at full size
 * PNG artifacts are saved via testInfo.outputPath for visual inspection.
 */

function pngSize(file: string): { width: number; height: number } {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function fillStop(
  page: Page,
  index: number,
  day: string,
  start: string,
  end: string,
  location: string
) {
  const row = page.getByTestId(`stop-row-${index}`);
  await row.getByLabel(`Stop ${index + 1} day`).selectOption({ label: day });
  await row.getByLabel(`Stop ${index + 1} start time`).fill(start);
  await row.getByLabel(`Stop ${index + 1} end time`).fill(end);
  await row.getByLabel(`Stop ${index + 1} location`).fill(location);
}

async function generateAndSave(
  page: Page,
  squarePath: string,
  storyPath: string
) {
  const downloads: Download[] = [];
  const listener = (d: Download) => downloads.push(d);
  page.on("download", listener);
  const first = page.waitForEvent("download");
  await page.getByTestId("generate").click();
  await first;
  await expect.poll(() => downloads.length, { timeout: 15_000 }).toBe(2);
  page.off("download", listener);

  const byName = new Map<string, Download>();
  for (const d of downloads) byName.set(d.suggestedFilename(), d);
  const square = byName.get("find-us-this-week-square.png");
  const story = byName.get("find-us-this-week-story.png");
  expect(square).toBeTruthy();
  expect(story).toBeTruthy();
  await square!.saveAs(squarePath);
  await story!.saveAs(storyPath);
  expect(pngSize(squarePath)).toEqual({ width: 1080, height: 1080 });
  expect(pngSize(storyPath)).toEqual({ width: 1080, height: 1920 });
}

test("weekly refresh: prefilled data, edit one location, regenerate updated PNGs", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();

  await page.getByLabel("Business name").fill("Taco Cart");
  await fillStop(page, 0, "Wednesday", "11:00", "14:00", "Downtown Plaza");
  await page.getByRole("button", { name: "Add stop" }).click();
  await fillStop(page, 1, "Friday", "17:00", "21:00", "Riverside Brewery Yard");

  const sq1 = testInfo.outputPath("week1-square.png");
  const st1 = testInfo.outputPath("week1-story.png");
  await generateAndSave(page, sq1, st1);

  // Return visit: everything prefilled, only one location edited.
  await page.reload();
  await expect(page.getByLabel("Business name")).toHaveValue("Taco Cart");
  await expect(page.getByLabel("Stop 1 location")).toHaveValue("Downtown Plaza");
  await expect(page.getByLabel("Stop 2 location")).toHaveValue(
    "Riverside Brewery Yard"
  );
  await page.getByLabel("Stop 1 location").fill("Harbor Night Market");

  const sq2 = testInfo.outputPath("week2-square.png");
  const st2 = testInfo.outputPath("week2-story.png");
  await generateAndSave(page, sq2, st2);

  // Regenerated PNGs reflect the change (different pixels than week 1).
  expect(fs.readFileSync(sq2).equals(fs.readFileSync(sq1))).toBe(false);
  expect(fs.readFileSync(st2).equals(fs.readFileSync(st1))).toBe(false);

  // The edit persisted without re-entering anything else.
  await page.reload();
  await expect(page.getByLabel("Stop 1 location")).toHaveValue(
    "Harbor Night Market"
  );
  await expect(page.getByLabel("Business name")).toHaveValue("Taco Cart");
});

test("7 stops with a 40+ char location render both full-size PNGs", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();

  await page.getByLabel("Business name").fill("Seven Stop Smokehouse");

  const longLoc =
    "The Extremely Long Farmers Market Pavilion at Riverside Commons West Entrance"; // 78 chars
  expect(longLoc.length).toBeGreaterThan(40);

  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  for (let i = 0; i < 7; i++) {
    if (i > 0) await page.getByRole("button", { name: "Add stop" }).click();
    const loc = i === 3 ? longLoc : `Stop ${i + 1} Plaza District`;
    await fillStop(page, i, days[i], "11:00", "14:00", loc);
  }
  // Add stop is capped at MAX_STOPS = 7.
  await expect(page.getByRole("button", { name: "Add stop" })).toBeDisabled();

  const sq = testInfo.outputPath("seven-square.png");
  const st = testInfo.outputPath("seven-story.png");
  await generateAndSave(page, sq, st);

  // ICS contains all 7 stops including the long (folded) location.
  const icsPromise = page.waitForEvent("download");
  await page.getByTestId("download-ics").click();
  const icsDownload = await icsPromise;
  const icsPath = testInfo.outputPath("seven.ics");
  await icsDownload.saveAs(icsPath);
  const ics = fs.readFileSync(icsPath, "utf8");
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(7);
  const unfolded = ics.replace(/\r\n /g, "");
  expect(unfolded).toContain(`LOCATION:${longLoc}`);
});
