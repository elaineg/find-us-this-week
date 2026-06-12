"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AppData, Stop } from "@/lib/types";
import { DAY_NAMES, DAY_ORDER, MAX_STOPS, newStop } from "@/lib/types";
import { loadData, saveData } from "@/lib/storage";
import { downscaleToDataUrl } from "@/lib/image";
import { buildIcs } from "@/lib/ics";
import { canvasToPngDownload, loadLogoImage, renderSchedule } from "@/lib/render";

const emptySubscribe = () => () => {};

/** True after hydration; SSR and the hydration render both see false. */
function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export default function Home() {
  const mounted = useMounted();
  // Lazy initializer: reads localStorage once on the client, defaults on SSR.
  const [data, setData] = useState<AppData>(loadData);
  const [status, setStatus] = useState<string>("");
  const previewRef = useRef<HTMLCanvasElement>(null);

  // Persist on every change (and again on generate). Quota is safe because
  // the logo is downscaled before it ever reaches state.
  const update = (patch: Partial<AppData>) => {
    setData((prev) => {
      const next = { ...prev, ...patch };
      saveData(next);
      return next;
    });
  };

  const updateStop = (id: string, patch: Partial<Stop>) => {
    update({
      stops: data.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  // Live preview of the square graphic. Drawing only — no state set here.
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    (async () => {
      const logoImg = await loadLogoImage(data.logo);
      const canvas = previewRef.current;
      if (!cancelled && canvas) {
        renderSchedule(canvas, data, 1080, 1080, logoImg);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [data, mounted]);

  const onLogoChange = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await downscaleToDataUrl(file, 256);
      update({ logo: dataUrl });
      setStatus("");
    } catch {
      setStatus("Could not read that image — try a PNG or JPG.");
    }
  };

  const generate = async () => {
    const ok = saveData(data);
    const logoImg = await loadLogoImage(data.logo);
    const square = document.createElement("canvas");
    renderSchedule(square, data, 1080, 1080, logoImg);
    canvasToPngDownload(square, "find-us-this-week-square.png");
    const story = document.createElement("canvas");
    renderSchedule(story, data, 1080, 1920, logoImg);
    canvasToPngDownload(story, "find-us-this-week-story.png");
    setStatus(
      ok
        ? "Downloaded square + story PNGs. Your schedule is saved for next week."
        : "Downloaded square + story PNGs. (Heads up: saving locally failed.)"
    );
  };

  const downloadIcs = () => {
    const ics = buildIcs(data.businessName, data.stops);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "find-us-this-week.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-6 sm:p-10">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Find Us This Week</h1>
        <p className="mt-1 text-gray-500">
          Turn this week&apos;s stops into Instagram-ready schedule graphics and a
          calendar file. Everything stays in your browser.
        </p>
      </header>

      {!mounted ? (
        <p className="text-gray-400" data-testid="loading">
          Loading your saved schedule…
        </p>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
          <div className="space-y-8">
            {/* Business */}
            <section>
              <label htmlFor="business-name" className="block text-sm font-semibold">
                Business name
              </label>
              <input
                id="business-name"
                type="text"
                value={data.businessName}
                onChange={(e) => update({ businessName: e.target.value })}
                placeholder="Taco Cart"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-base outline-none focus:border-gray-500"
              />
            </section>

            {/* Stops */}
            <section>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  This week&apos;s stops ({data.stops.length}/{MAX_STOPS})
                </h2>
                <button
                  type="button"
                  onClick={() => update({ stops: [...data.stops, newStop()] })}
                  disabled={data.stops.length >= MAX_STOPS}
                  className="rounded-md border border-gray-300 px-3 py-1 text-sm font-medium hover:bg-gray-50 disabled:opacity-40"
                >
                  Add stop
                </button>
              </div>
              <ul className="mt-3 space-y-3">
                {data.stops.map((stop, i) => (
                  <li
                    key={stop.id}
                    data-testid={`stop-row-${i}`}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 p-3"
                  >
                    <select
                      aria-label={`Stop ${i + 1} day`}
                      value={stop.day}
                      onChange={(e) => updateStop(stop.id, { day: Number(e.target.value) })}
                      className="rounded-md border border-gray-300 px-2 py-2 text-sm"
                    >
                      {DAY_ORDER.map((d) => (
                        <option key={d} value={d}>
                          {DAY_NAMES[d]}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={`Stop ${i + 1} start time`}
                      type="time"
                      value={stop.start}
                      onChange={(e) => updateStop(stop.id, { start: e.target.value })}
                      className="rounded-md border border-gray-300 px-2 py-2 text-sm"
                    />
                    <span className="text-gray-400">–</span>
                    <input
                      aria-label={`Stop ${i + 1} end time`}
                      type="time"
                      value={stop.end}
                      onChange={(e) => updateStop(stop.id, { end: e.target.value })}
                      className="rounded-md border border-gray-300 px-2 py-2 text-sm"
                    />
                    <input
                      aria-label={`Stop ${i + 1} location`}
                      type="text"
                      value={stop.location}
                      onChange={(e) => updateStop(stop.id, { location: e.target.value })}
                      placeholder="Downtown Plaza"
                      className="min-w-40 flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      aria-label={`Remove stop ${i + 1}`}
                      onClick={() =>
                        update({ stops: data.stops.filter((s) => s.id !== stop.id) })
                      }
                      disabled={data.stops.length <= 1}
                      className="rounded-md px-2 py-1 text-sm text-gray-400 hover:text-red-600 disabled:opacity-30"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {/* Branding */}
            <section className="flex flex-wrap items-end gap-6">
              <div>
                <label htmlFor="color1" className="block text-sm font-semibold">
                  Background color
                </label>
                <input
                  id="color1"
                  type="color"
                  value={data.color1}
                  onChange={(e) => update({ color1: e.target.value })}
                  className="mt-1 h-10 w-16 cursor-pointer rounded border border-gray-300"
                />
              </div>
              <div>
                <label htmlFor="color2" className="block text-sm font-semibold">
                  Accent color
                </label>
                <input
                  id="color2"
                  type="color"
                  value={data.color2}
                  onChange={(e) => update({ color2: e.target.value })}
                  className="mt-1 h-10 w-16 cursor-pointer rounded border border-gray-300"
                />
              </div>
              <div>
                <label htmlFor="logo" className="block text-sm font-semibold">
                  Logo (optional)
                </label>
                <input
                  id="logo"
                  type="file"
                  accept="image/*"
                  onChange={(e) => onLogoChange(e.target.files?.[0] ?? null)}
                  className="mt-1 text-sm"
                />
              </div>
              {data.logo && (
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={data.logo}
                    alt="Logo preview"
                    data-testid="logo-preview"
                    className="h-12 w-12 rounded object-contain ring-1 ring-gray-200"
                  />
                  <button
                    type="button"
                    onClick={() => update({ logo: null })}
                    className="text-sm text-gray-500 underline hover:text-red-600"
                  >
                    Remove logo
                  </button>
                </div>
              )}
            </section>

            {/* Actions */}
            <section className="flex flex-wrap items-center gap-3 border-t border-gray-200 pt-6">
              <button
                type="button"
                onClick={generate}
                data-testid="generate"
                className="rounded-lg bg-gray-900 px-5 py-2.5 font-semibold text-white hover:bg-gray-700"
              >
                Generate graphics
              </button>
              <button
                type="button"
                onClick={downloadIcs}
                data-testid="download-ics"
                className="rounded-lg border border-gray-300 px-5 py-2.5 font-semibold hover:bg-gray-50"
              >
                Download .ics
              </button>
              <p
                aria-live="polite"
                data-testid="status"
                className="text-sm text-gray-500"
              >
                {status}
              </p>
            </section>
          </div>

          {/* Live preview */}
          <aside>
            <h2 className="text-sm font-semibold">Preview (square)</h2>
            <canvas
              ref={previewRef}
              data-testid="preview"
              className="mt-2 w-full max-w-80 rounded-lg shadow"
            />
            <p className="mt-2 text-xs text-gray-400">
              Downloads are full-resolution: 1080×1080 (post) and 1080×1920
              (story).
            </p>
          </aside>
        </div>
      )}
    </main>
  );
}
