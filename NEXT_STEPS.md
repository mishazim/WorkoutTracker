# GymTracker — Next Steps

Everything is built and syntax-checked. What's left is the one-time setup, which can't
be scripted from the PC — it's done in the Google Apps Script editor and on the iPhone.
Detailed walkthroughs live in `SETUP.md` and `shortcuts.md`; this is the checklist.

## 1. Google side (~7 min) — see `SETUP.md`
- [ ] Create a blank Google Sheet named `GymTracker`.
- [ ] In it: **Extensions ▸ Apps Script**, delete the stub, paste all of `Code.gs`, save.
- [ ] **Set `CONFIG.SECRET`** at the top to your own random string (the repo ships a
      `gt_REPLACE_ME` placeholder) — use the SAME value on the phone.
- [ ] Run the `initSetup` function → authorize (Advanced ▸ Go to GymTracker ▸ Allow).
      Confirms the `Sessions` tab + a green **Gym** calendar were created.
- [ ] (Optional) Run `selfTest` to log a fake visit, then delete the test event/row.
- [ ] **Deploy ▸ New deployment ▸ Web app**: Execute as **Me**, Who has access **Anyone**.
- [ ] Copy the Web app URL (ends in `/exec`) — needed for the iPhone.

## 2. Verify from PC (optional) — see `SETUP.md` §6
- [ ] `cd C:\Users\mzimm\Projects\GymTracker`
- [ ] `.\test_webhook.ps1 -Url "<your /exec URL>" -Secret "<your secret>" -Action both`
      (a `both` run reports `discarded` because it's under the 12-min minimum — that's
      expected and still proves the round-trip works).

## 3. iPhone side (~7 min) — see `shortcuts.md`
- [ ] Build Shortcut **`Gym Arrive`** (POST `{"action":"start","secret":"…"}` to the URL).
- [ ] Build Shortcut **`Gym Leave`** (same, but `"action":"end"`).
- [ ] Automation: **When I Arrive** at the the gym pin (~100 m radius) → run `Gym Arrive`,
      **Ask Before Running OFF**.
- [ ] Automation: **When I Leave** that pin → run `Gym Leave`, **Ask Before Running OFF**.
- [ ] Settings ▸ Privacy & Security ▸ Location Services ▸ Shortcuts → **Always**.

## 4. First real test
- [ ] Next gym trip: confirm a `🏋️ Gym` event appears on arrival and its end
      time + duration fill in after you leave. Add workout details in the event notes.

## Things to know
- The web app **must** be "Anyone" access (the phone calls it unauthenticated); the
  SECRET in the POST body is the only guard.
- iOS geofence triggers can lag 1–3 min; the session uses the actual fire time.
- Re-deploying later: **Manage deployments ▸ edit ▸ New version** keeps the same URL.
- Tunables live in the `CONFIG` block of `Code.gs` (min duration = 12 min, event title,
  calendar name, timezone) — re-deploy a new version after changing them.

## 5. Android support — TODO (not built yet)
Right now GymTracker's trigger is **iPhone-only** (iOS Shortcuts geofence automations).
The Google Apps Script backend is platform-agnostic — it just receives
`POST {action, secret}` — so adding Android means building an equivalent client-side
geofence trigger that hits the same `/exec` URL. Options to evaluate:
- [ ] **Tasker + AutoLocation** (or Tasker's built-in location/geofence) → HTTP POST
      task on enter/exit. Closest 1:1 to the iOS Shortcuts approach.
- [ ] **Google Home Routines / Wear** or **MacroDroid** as no-cost alternatives.
- [ ] A small native app using the Android **Geofencing API** (`GeofencingClient`) +
      a foreground/background service that POSTs start/end. Most robust, most work.
- [ ] Write an `android.md` recipe mirroring `shortcuts.md` once an approach is chosen.
- [ ] Update `README.md` so it no longer implies iPhone-only.

## Optional / not done yet
- Single the gym branch assumed; add more Arrive/Leave automations for other locations.
- Repo is **public** at https://github.com/mishazim/GymTracker (committed secret was
  scrubbed; real secret lives only in the gitignored `secret.local.txt`).
