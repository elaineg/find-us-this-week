# Find Us This Week

Purpose: lets a food truck or market vendor turn this week's stops into branded Instagram-ready schedule graphics (square + story) plus a downloadable calendar file, with everything remembered locally so the weekly refresh takes under a minute.

Problem: A food-truck owner or farmers-market vendor, every Sunday night in season (~weekly, roughly 30–40 weeks/yr), posts a "where we'll be this week" graphic to Instagram, today by reopening a Canva/PosterMyWall template and hand-editing 5–7 day/time/location text boxes (~15–20 min).

Beats alternative: Canva free / PosterMyWall (160+ food-truck templates, account required) and Template.net's no-signup document editor are all dumb text boxes — no structured stop data, no memory between weeks, separate manual edits for square and story sizes, and no calendar output. This tool keeps stops, brand colors, and logo in localStorage, prefills last week on load, renders BOTH the 1080×1080 square and 1080×1920 story PNG from the same data in one click, and emits a matching .ics — cutting the weekly job from ~15–20 min to ~1–2 min. No free hosted no-signup competitor combines these (re-verified 2026-06-12).

Core flows:
1. First visit: vendor enters their business name, 1–7 stops (day of this week, start–end time, location name), picks two brand colors, and optionally uploads a logo (downscaled client-side and stored as a data URL); clicking "Generate graphics" renders and downloads BOTH a 1080×1080 square PNG and a 1080×1920 story PNG from the same data, fully client-side (canvas, no server round-trip).
2. Weekly refresh (the differentiator): on a return visit, last week's stops, business name, brand colors, and logo are prefilled from localStorage; the vendor edits only the stops that changed and regenerates both PNGs — whole flow under 60 seconds.
3. Calendar handoff: one click downloads a .ics file containing one VEVENT per stop, with DTSTART/DTEND matching the entered day and times for the current week and LOCATION set to the entered location name, importable into Google/Apple Calendar.

Success checks:
- Entering business name "Taco Cart" and 3 stops (e.g. "Wed 11:00–14:00, Downtown Plaza") then clicking "Generate graphics" downloads two PNG files; inspecting them shows exactly 1080×1080 and 1080×1920 pixels, and both images display the business name and all 3 stops with their day, time, and location.
- With browser dev tools open on the Network tab, generating the graphics sends no request containing stop, color, or logo data — rendering is fully client-side.
- After generating, closing and reopening the page shows the same stops, business name, brand colors, and logo already prefilled; changing one stop's location and regenerating produces updated PNGs without re-entering anything else.
- Clicking the .ics download yields a file with one VEVENT per entered stop whose DTSTART matches the stop's day/start time, DTEND its end time, and LOCATION its location text; the file imports into Google Calendar without errors.
- Uploading a large photo (e.g. 4000px wide) as the logo succeeds without a storage error (it is downscaled before saving), and with no logo uploaded the graphics still render cleanly with name and colors only.
- With 7 stops including a 40+ character location name, both PNGs show every stop with no text clipped at the canvas edge: long names wrap or truncate with an ellipsis instead of shrinking below a legible size.

Out of scope:
- Hosted/subscribable ICS feed URL (downloadable .ics only — a stable feed needs a backend; explicitly deferred per problem-analyst).
- Accounts, cloud sync, or any server-side storage (localStorage only; no database).
- Posting directly to Instagram or any social API integration.
- Multi-week planning, recurring schedules, or schedule history beyond last week's prefill.
- Template gallery / multiple layouts (one good layout per format; colors + logo are the branding).
- Map embeds or geocoding of locations (location is free text).

Production URL: https://find-us-this-week.vercel.app
