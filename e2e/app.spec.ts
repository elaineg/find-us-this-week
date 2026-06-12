import { test, expect, type Download, type Page } from "@playwright/test";
import fs from "node:fs";

function pngSize(file: string): { width: number; height: number } {
  const buf = fs.readFileSync(file);
  // PNG signature + IHDR: width at byte 16, height at byte 20 (big-endian).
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

test("fill form, generate both PNGs, ics, reload prefill — all client-side", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();

  await page.getByLabel("Business name").fill("Taco Cart");
  await fillStop(page, 0, "Wednesday", "11:00", "14:00", "Downtown Plaza");
  await page.getByRole("button", { name: "Add stop" }).click();
  await fillStop(page, 1, "Friday", "17:00", "21:00", "Riverside Brewery Yard");
  await page.getByRole("button", { name: "Add stop" }).click();
  await fillStop(
    page,
    2,
    "Saturday",
    "08:00",
    "13:00",
    "The Extremely Long Farmers Market Pavilion at Riverside Commons"
  );

  // Watch the network: generating must not send user data anywhere.
  const userDataRequests: string[] = [];
  page.on("request", (req) => {
    const url = req.url();
    const body = req.postData() ?? "";
    if (
      body.includes("Taco Cart") ||
      body.includes("Downtown Plaza") ||
      url.includes("Downtown") ||
      url.includes("Taco")
    ) {
      userDataRequests.push(`${req.method()} ${url}`);
    }
  });

  // Generate triggers two downloads: square first, then story.
  const downloads: Download[] = [];
  page.on("download", (d) => downloads.push(d));
  const first = page.waitForEvent("download");
  await page.getByTestId("generate").click();
  await first;
  await expect.poll(() => downloads.length, { timeout: 15_000 }).toBe(2);

  const byName = new Map<string, Download>();
  for (const d of downloads) byName.set(d.suggestedFilename(), d);
  const square = byName.get("find-us-this-week-square.png");
  const story = byName.get("find-us-this-week-story.png");
  expect(square).toBeTruthy();
  expect(story).toBeTruthy();

  const squarePath = testInfo.outputPath("square.png");
  const storyPath = testInfo.outputPath("story.png");
  await square!.saveAs(squarePath);
  await story!.saveAs(storyPath);
  expect(pngSize(squarePath)).toEqual({ width: 1080, height: 1080 });
  expect(pngSize(storyPath)).toEqual({ width: 1080, height: 1920 });

  // ICS download: one VEVENT per stop, CRLF endings, locations present.
  const icsPromise = page.waitForEvent("download");
  await page.getByTestId("download-ics").click();
  const icsDownload = await icsPromise;
  const icsPath = testInfo.outputPath("schedule.ics");
  await icsDownload.saveAs(icsPath);
  const ics = fs.readFileSync(icsPath, "utf8");
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  expect(ics).toContain("LOCATION:Downtown Plaza");
  expect(/[^\r]\n/.test(ics)).toBe(false);

  expect(userDataRequests).toEqual([]);

  // Reload: everything prefilled from localStorage.
  await page.reload();
  await expect(page.getByLabel("Business name")).toHaveValue("Taco Cart");
  await expect(page.getByLabel("Stop 1 location")).toHaveValue("Downtown Plaza");
  await expect(page.getByLabel("Stop 1 day")).toHaveValue("3"); // Wednesday
  await expect(page.getByLabel("Stop 1 start time")).toHaveValue("11:00");
  await expect(page.getByLabel("Stop 3 location")).toHaveValue(
    "The Extremely Long Farmers Market Pavilion at Riverside Commons"
  );
  await expect(page.getByLabel("Stop 2 location")).toHaveValue(
    "Riverside Brewery Yard"
  );
});

test("4000px logo upload downscales without storage errors and survives reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();

  await page.getByLabel("Business name").fill("Big Logo Truck");

  // Build a 4000×4000 image in the browser and feed it to the file input.
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 4000;
    canvas.height = 4000;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ff0066";
    ctx.fillRect(0, 0, 4000, 4000);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 400px sans-serif";
    ctx.fillText("LOGO", 800, 2100);
    const blob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), "image/png")
    );
    const file = new File([blob], "huge-logo.png", { type: "image/png" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("logo") as HTMLInputElement;
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await expect(page.getByTestId("logo-preview")).toBeVisible();
  // Stored logo is downscaled: data URL stays small (well under quota).
  const storedLogoLength = await page.evaluate(() => {
    const raw = window.localStorage.getItem("find-us-this-week:v1");
    return raw ? (JSON.parse(raw).logo ?? "").length : -1;
  });
  expect(storedLogoLength).toBeGreaterThan(100);
  expect(storedLogoLength).toBeLessThan(200_000);

  // Logo persists across reload.
  await page.reload();
  await expect(page.getByTestId("logo-preview")).toBeVisible();
  await expect(page.getByLabel("Business name")).toHaveValue("Big Logo Truck");
});
