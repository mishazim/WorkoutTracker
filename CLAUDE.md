# WorkoutTracker — project context for Claude

Auto-logs every gym visit (date, start, end, duration) to a dedicated Google **Gym**
calendar + a Google Sheet. Michael adds workout details manually in the event notes.

## Why this design
Michael goes to **a gym**, which has **NO public API** (it's a white-label
member app), so we can't hook the check-in. The trigger is instead the **iPhone
geofence** (Arrive = start, Leave = end) — more reliable than the API would've been.
Michael still checks in at the gym normally; that is not the software trigger.

## Architecture
iPhone Shortcuts geofence (Arrive/Leave personal automations, Ask-Before-Running OFF)
→ POST `{action:start|end, secret}` to a **Google Apps Script web app** (bound to the
Sheet, runs as Michael's account = native Calendar+Sheets, free, always-on, no
OAuth/API keys) → creates/updates the Gym calendar event + writes the Sheet row.
Calendar start/end times are rounded to the nearest `CAL_SNAP_MIN` (15 min) so events
land on Google Calendar's native grid; the Sheet and the duration/discard math always
use the exact, unrounded geofence-fire timestamps, and those exact times are also
written into the event description (`Actual: 5:07 PM–6:41 PM (94 min)`).

## Files
- `Code.gs` — the whole Apps Script web app (`doPost` start/end, secret check, dedup on
  re-entry, stale-session auto-close, <12 min discard deletes the event). `initSetup()`
  creates calendar+tab; `selfTest()` simulates a visit. CONFIG block at top.
  When the Leave geofence never fires, `closeStaleOpen_()` marks the Sheet row
  `ABANDONED (no exit)` **and** retitles the orphaned event to
  `EVENT_TITLE_ABANDONED` with a description saying the block is the
  `TENTATIVE_LEN_MIN` placeholder, not a measured duration.
- `SETUP.md` — Google side: paste `Code.gs`, run `initSetup`, deploy as Web app
  (Execute as Me / Anyone), copy `/exec` URL.
- `shortcuts.md` — exact click-by-click for the 2 Shortcuts (Gym Arrive/Leave) + 2
  geofence automations.
- `NEXT_STEPS.md` — the running checklist.
- `test_webhook.ps1` — PowerShell tester that POSTs start/end to the deployed URL.
- `README.md` — overview + gym-app no-API rationale.

## Locked decisions
iPhone (iOS Shortcuts), Google Calendar, fully-automatic geofence (no taps), calendar +
data log (Sheet). Dedicated "Gym" calendar (not primary). Defaults:
`MIN_DURATION_MIN=12` (drive-by filter), `EVENT_TITLE="🏋️ Gym"`,
`MAX_OPEN_HOURS=4`, `TIMEZONE=America/New_York`, `CAL_SNAP_MIN=15` (calendar rounding),
`EVENT_TITLE_ABANDONED="⚠️ Gym (no exit detected)"`. Rounding policy is
**nearest-15 on both ends** (chosen over floor/ceil variants for smallest average error).

## Status (2026-10-06)
- **Leave never logged a real visit from 2026-06-13 to 2026-10-02** (all `ABANDONED (no
  exit)`). Cause: the iPhone `Gym Leave` Text action has a stray line break after `end`,
  making the body invalid JSON, so every Leave was rejected. Version 5 (2026-10-06) strips
  control characters before parsing; a real geofence-triggered visit hasn't confirmed it yet.
- **`Log` tab (Version 4, 2026-10-06):** `doPost` appends one row per request, accepted
  or rejected (time, action, body length, result, detail — never the secret). Check it
  first whenever a visit fails to log. `handleEnd_` also closes stale open sessions
  first, so a late Leave can't log a days-long session.
- The live `/exec` URL is recorded in the gitignored `secret.local.txt`.
- Calendar event times are rounded to the nearest 15 min, the exact times are written into
  the event description, and abandoned sessions get flagged on the calendar.
- **Deployed as Version 3 (2026-07-29).** The 15-min rounding was committed on 2026-07-21
  but never published — the live web app was still Version 1 (2026-06-12) until now.
  **Editing `Code.gs` changes nothing until you publish:** Deploy ▸ Manage deployments ▸ ✏️
  ▸ Version: **New version** ▸ Deploy (keeps the same Deployment ID and `/exec` URL).
  Liveness check: open the `/exec` URL — `doGet` returns `{"service":"WorkoutTracker",...}`.

## Gotchas
- **PowerShell 5.1 + non-ASCII:** the Write tool writes UTF-8 without BOM, which PS 5.1
  misreads → keep `.ps1` files **ASCII-only**. (`Code.gs` may keep em-dash/emoji since
  it's pasted into the browser Apps Script editor, not read by PS.)
- iOS geofence triggers lag **1-3 min**; Shortcuts needs **"Always"** location permission.
- Web app "Who has access: **Anyone**" is required (the phone calls it unauthenticated);
  the `SECRET` in the POST body is the only guard.
- Re-deploy via **Manage deployments ▸ New version** to keep the same `/exec` URL.
