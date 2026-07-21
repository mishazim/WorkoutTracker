# WorkoutTracker — Setup

One-time setup (~15 min). After this, every gym visit is logged automatically:
the iPhone detects you arriving/leaving the gym, and a Google Apps Script writes a
session to a dedicated **Gym** calendar and a Google Sheet.

```
iPhone geofence (Arrive / Leave)  ──►  Apps Script web app  ──►  Gym calendar + Sheet
```

There is **no the gym integration** — the gym has no public API, so the
phone's geofence is the trigger. You keep tapping into the gym exactly as you do now.

---

## Part A — Google side (the backend)

### 1. Create the Sheet + script

1. Go to <https://sheets.google.com> and create a **blank spreadsheet**. Name it
   `WorkoutTracker`.
2. In it, open **Extensions ▸ Apps Script**. This creates a script *bound* to the
   sheet (so it can write to it with no extra permissions).
3. Delete the empty `function myFunction() {}` and **paste the entire contents of
   `Code.gs`** from this project. Click the 💾 save icon.

### 2. Set your secret (optional but recommended)

At the top of `Code.gs`, `CONFIG.SECRET` is a placeholder (`gt_REPLACE_ME`). **Change
it to your own random string** before deploying. **Whatever it is, you'll paste the
same value into the iPhone Shortcut later.**

### 3. Initialize + authorize

1. In the Apps Script toolbar, choose the function **`initSetup`** and click **Run**.
2. A consent dialog appears → **Review permissions** → pick your Google account →
   "Google hasn't verified this app" → **Advanced ▸ Go to WorkoutTracker (unsafe)** →
   **Allow**. (It's your own script; this is expected for personal scripts.)
3. Open **View ▸ Logs** (or *Execution log*). You should see the `Sessions` tab and a
   new **Gym** calendar were created. Check <https://calendar.google.com> — a green
   **Gym** calendar now exists in the left sidebar.

### 4. (Optional) Smoke-test the logic without the phone

Run the **`selfTest`** function once. It simulates a full visit. You should see a
`LOGGED` row in the `Sessions` tab and a `🏋️ Gym` event on today's Gym
calendar. Delete that test event/row afterward.

### 5. Deploy as a web app

1. **Deploy ▸ New deployment**.
2. Gear icon ▸ **Web app**.
3. Set:
   - **Description:** `WorkoutTracker v1`
   - **Execute as:** **Me**
   - **Who has access:** **Anyone**  *(required — your phone calls it
     unauthenticated; the SECRET is what protects it)*
4. **Deploy**, authorize if asked, and **copy the Web app URL**. It ends in `/exec` —
   keep it handy for Part C.

> Re-deploying later: **Deploy ▸ Manage deployments ▸ (edit) ▸ Version: New version**
> so the URL stays the same.

### 6. (Optional) Verify from your PC

Use the included tester (PowerShell), pasting your URL + secret:

```powershell
cd C:\Users\mzimm\Projects\WorkoutTracker
.\test_webhook.ps1 -Url "https://script.google.com/macros/s/XXXX/exec" -Secret "gt_REPLACE_ME" -Action both
```

You should get `started` then `logged` JSON back, and see the event + row appear.

---

## Part B — Find your gym's coordinates

You'll need your the gym location for the geofence. Easiest: open Apple Maps, search
your the gym branch, and use that pin when creating the automation in Part C
(the Shortcuts automation lets you drop a pin and choose a radius). No coordinates to
copy by hand.

---

## Part C — iPhone side (the trigger)

See **`shortcuts.md`** for the exact, click-by-click recipe. In short you'll create:

1. **Two Shortcuts** — `Gym Arrive` and `Gym Leave` — each does one thing: POST to
   your web app URL (`{"action":"start"...}` / `{"action":"end"...}`) with the secret.
2. **Two Personal Automations** (Shortcuts app ▸ Automation tab):
   - **When I Arrive** at the gym → run `Gym Arrive`
   - **When I Leave** the gym → run `Gym Leave`
   - Turn **Ask Before Running → OFF** on both so they fire fully automatically.

---

## Daily use

- Drive to the gym → a `🏋️ Gym` event starts on your Gym calendar.
- Tap into the gym and work out as normal.
- Drive home → the event's end time + duration fill in, and the Sheet row is finalized.
- Open the calendar event whenever you like and type your workout details in the notes.
- Calendar start/end times are rounded to the nearest 15 min; the Sheet's `start_time`/
  `end_time`/`duration_min` columns keep the exact geofence-fire times.

## Tuning (edit `CONFIG` in `Code.gs`, then re-deploy a new version)

| Setting | Default | Meaning |
|---|---|---|
| `MIN_DURATION_MIN` | 12 | Visits shorter than this are discarded (drive-by filter) |
| `MAX_OPEN_HOURS` | 4 | An open session older than this is marked abandoned |
| `EVENT_TITLE` | `🏋️ Gym` | Calendar event title |
| `CALENDAR_NAME` | `Gym` | Dedicated calendar name |
| `TIMEZONE` | `America/New_York` | Used for all date/time formatting |
| `CAL_SNAP_MIN` | 15 | Calendar start/end times are rounded to this many minutes (the Sheet keeps exact times) |

## Troubleshooting

- **Nothing happens at the gym:** confirm the automation's **Ask Before Running** is
  off; iOS geofence triggers can lag 1-3 min. Make sure Location Services + Shortcuts
  have "Always" location permission.
- **`unauthorized` response:** the Shortcut's secret doesn't match `CONFIG.SECRET`.
- **Duplicate events:** geofence flapping — handled server-side (a second `start`
  within `MAX_OPEN_HOURS` is ignored), but you can also widen the geofence radius.
- **Multiple the gym branches:** add another "Arrive/Leave" automation per location,
  all pointing at the same two Shortcuts.
