# WorkoutTracker

> Automatically log every gym visit to a dedicated Google **Gym** calendar (and a
> Google Sheet) — start, end, and duration — with zero taps. Add your workout
> details to the event afterward.

## How it works

Your iPhone detects when you **arrive at** and **leave** the gym (a geofence
automation in the built-in **Shortcuts** app). Each event fires a tiny webhook to a
**Google Apps Script** web app running under your own Google account, which:

- on **arrive** → creates a `🏋️ Gym` event on your **Gym** calendar and
  opens a row in the Sheet;
- on **leave** → sets the event's end time, computes the **duration**, and finalizes
  the row.

```
iPhone geofence (Arrive / Leave)  ──►  Apps Script web app  ──►  Gym calendar + Sheet
```

No servers to host, no API keys, no monthly cost — Apps Script runs as you and has
native Calendar + Sheets access.

## Why not the the gym app?

the gym has **no public API** — its member app is a white-label member
product with no developer hooks, and even its own visit counter is unreliable. So the
phone's geofence is the trigger instead. You keep tapping into the gym exactly as you
do today; WorkoutTracker just runs alongside it. The geofence also naturally handles the
*leave* detection you wanted for ending the session.

## What's in here

| File | Role |
|---|---|
| `Code.gs` | The Apps Script web app (paste into a Sheet-bound script) |
| `SETUP.md` | One-time setup, start to finish (~15 min) |
| `shortcuts.md` | Exact click-by-click recipe for the two iOS Shortcuts + automations |
| `test_webhook.ps1` | Simulate arrive/leave POSTs from your PC to verify the backend |

## Quick start

See **SETUP.md**. In brief:

1. New Google Sheet ▸ **Extensions ▸ Apps Script** ▸ paste `Code.gs`.
2. Run `initSetup` (creates the `Gym` calendar + `Sessions` tab), then **Deploy ▸ Web
   app** and copy the `/exec` URL.
3. Build the `Gym Arrive` / `Gym Leave` shortcuts + Arrive/Leave automations on the
   iPhone (`shortcuts.md`), pasting in that URL + your secret + your gym's pin.

## Reliability notes

- iOS geofence triggers can lag **1-3 min**; the session uses the actual fire time.
- Calendar start/end times are **rounded to the nearest 15 minutes** so events land
  cleanly on Google Calendar's native grid; the Sheet keeps the exact fire times, and
  the 12-minute filter below is computed from those exact times, not the rounded ones.
- Brief stops near the gym are filtered out by a **12-minute minimum** (tunable).
- Geofence flapping and missed "leave" triggers are handled server-side (dedup +
  stale-session cleanup).

## FAQ

**How often does WorkoutTracker ping my phone or use data while I'm at the gym?**
It doesn't. WorkoutTracker is **event-driven, not polling** — there is no loop that checks
your location on an interval. The whole system fires exactly **two tiny network
requests per visit**: one `POST` when you cross the geofence on **arrive**, and one when
you cross it on **leave**. Each is a ~60-byte JSON body, so a full visit costs a fraction
of a kilobyte. During your actual workout, **nothing runs** — no network calls, no GPS.

**Could it be draining my battery or weakening my signal during my workout?**
No. iOS geofencing uses OS-level **region monitoring**, which detects boundary crossings
via cell-tower and Wi-Fi transitions — **not** continuous GPS — and is designed by Apple
to be near-zero power. While you're inside the gym, the geofence is dormant. Signal/battery
fade inside a gym is almost always **the building itself**: concrete and steel attenuate
cellular signal, and your phone ramps up its transmit power to compensate, which drains
the battery. That happens regardless of whether WorkoutTracker is installed. (Wi-Fi calling
can help if your gym has Wi-Fi.)

**Is there anything to tune to reduce pings?**
There's no polling interval to lower because there is no polling. The only real-world
extra calls come from **geofence "flapping"** if you linger right at the edge of the
radius — and those are harmless (the backend dedups duplicate starts as `already_open`).
To minimize even those, tune the **iOS automation**, not the code: use a sensible
**radius (~100–150 m)** and optionally restrict the **Time Range** to your gym hours
(see `shortcuts.md`).
