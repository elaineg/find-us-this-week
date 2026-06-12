import type { AppData } from "./types";
import { DAY_ABBREV } from "./types";
import {
  ellipsize,
  formatTimeRange,
  readableTextColor,
  wrapText,
} from "./textfit";
import { dateForDayInCurrentWeek } from "./ics";

/**
 * Pure-client canvas rendering of the schedule graphics.
 * Both formats (1080×1080 square, 1080×1920 story) share this code path.
 */

const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const MIN_FONT = 26; // legibility floor — text ellipsizes rather than shrink below this

function setFont(ctx: CanvasRenderingContext2D, size: number, weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

function measureWith(ctx: CanvasRenderingContext2D): (t: string) => number {
  return (t: string) => ctx.measureText(t).width;
}

function weekRangeLabel(ref: Date): string {
  const start = dateForDayInCurrentWeek(0, ref);
  const end = dateForDayInCurrentWeek(6, ref);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${fmt(start)} – ${fmt(end)}`;
}

/** Pick the largest font size in [min, max] at which text fits maxWidth. */
function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  min: number,
  max: number,
  weight = 800
): number {
  for (let size = max; size > min; size -= 2) {
    setFont(ctx, size, weight);
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  return min;
}

export function renderSchedule(
  canvas: HTMLCanvasElement,
  data: AppData,
  width: number,
  height: number,
  logoImg: HTMLImageElement | null = null,
  ref: Date = new Date()
): void {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const bg = data.color1;
  const accent = data.color2;
  const textColor = readableTextColor(bg);
  const accentText = readableTextColor(accent);

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  // Accent bars top and bottom
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 14);
  ctx.fillRect(0, height - 14, width, 14);

  const pad = 64;
  const contentW = width - pad * 2;
  let y = height === width ? 56 : 120; // a bit more headroom on the tall story

  // Logo (centered), pre-decoded by the caller via loadLogoImage()
  if (logoImg && logoImg.naturalWidth > 0) {
    const maxLogo = height === width ? 150 : 220;
    const scale = Math.min(
      maxLogo / logoImg.naturalWidth,
      maxLogo / logoImg.naturalHeight,
      1
    );
    const lw = logoImg.naturalWidth * scale;
    const lh = logoImg.naturalHeight * scale;
    ctx.drawImage(logoImg, (width - lw) / 2, y, lw, lh);
    y += lh + 28;
  }

  // Business name — fit to width, ellipsize at minimum size if still too wide
  const name = data.businessName.trim() || "This Week";
  const nameSize = fitFontSize(ctx, name, contentW, 40, height === width ? 88 : 96);
  setFont(ctx, nameSize, 800);
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(ellipsize(name, contentW, measureWith(ctx)), width / 2, y);
  y += nameSize + 18;

  // "FIND US THIS WEEK · Jun 8 – Jun 14"
  const subSize = height === width ? 32 : 38;
  setFont(ctx, subSize, 600);
  ctx.fillStyle = accent;
  ctx.fillText(`FIND US THIS WEEK  ·  ${weekRangeLabel(ref)}`, width / 2, y);
  y += subSize + (height === width ? 36 : 56);

  // Stops
  const stops = data.stops;
  const bottomPad = height === width ? 48 : 110;
  const areaH = height - bottomPad - y;
  const n = Math.max(stops.length, 1);
  const gap = height === width ? 14 : 22;
  const rowH = (areaH - gap * (n - 1)) / n;

  // Fonts scale with row height but never below MIN_FONT.
  const dayFont = Math.max(MIN_FONT, Math.min(rowH * 0.3, height === width ? 40 : 48));
  const locFont = Math.max(MIN_FONT, Math.min(rowH * 0.28, height === width ? 38 : 46));
  // Allow the location a second line only when the row is tall enough.
  const locLines = rowH >= dayFont + 2 * locFont * 1.3 + 24 ? 2 : 1;

  ctx.textAlign = "left";
  const chipW = 150;
  const rowPadX = 32;

  stops.forEach((stop, i) => {
    const rowY = y + i * (rowH + gap);
    // Row card
    ctx.fillStyle = textColor === "#ffffff" ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.06)";
    roundRect(ctx, pad, rowY, contentW, rowH, 18);
    ctx.fill();
    // Day chip
    ctx.fillStyle = accent;
    roundRect(ctx, pad, rowY, chipW, rowH, 18);
    ctx.fill();
    setFont(ctx, Math.max(MIN_FONT, Math.min(dayFont, 38)), 800);
    ctx.fillStyle = accentText;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(DAY_ABBREV[stop.day] ?? "", pad + chipW / 2, rowY + rowH / 2 + 2);

    // Time + location
    ctx.textAlign = "left";
    const textX = pad + chipW + rowPadX;
    const textW = contentW - chipW - rowPadX * 2;
    const time = formatTimeRange(stop.start, stop.end);
    setFont(ctx, dayFont, 700);
    const measure = measureWith(ctx);
    const timeText = ellipsize(time, textW, measure);

    setFont(ctx, locFont, 500);
    const locMeasure = measureWith(ctx);
    const loc = stop.location.trim() || "TBA";
    const lines = wrapText(loc, textW, locLines, locMeasure);

    const blockH = dayFont + 10 + lines.length * locFont * 1.25;
    let ty = rowY + (rowH - blockH) / 2;
    ctx.textBaseline = "top";
    setFont(ctx, dayFont, 700);
    ctx.fillStyle = textColor;
    ctx.fillText(timeText, textX, ty);
    ty += dayFont + 10;
    setFont(ctx, locFont, 500);
    ctx.fillStyle = textColor === "#ffffff" ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.75)";
    for (const line of lines) {
      ctx.fillText(line, textX, ty);
      ty += locFont * 1.25;
    }
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Decode a logo data URL into an HTMLImageElement renderSchedule can draw. */
export async function loadLogoImage(logo: string | null): Promise<HTMLImageElement | null> {
  if (!logo) return null;
  const img = new Image();
  img.src = logo;
  try {
    await img.decode();
    return img;
  } catch {
    // Render without the logo rather than failing the whole graphic.
    return null;
  }
}

export function canvasToPngDownload(canvas: HTMLCanvasElement, filename: string): void {
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
