# iOS Shortcuts — exact recipe

The iPhone side can't be scripted from a PC, so here is the precise, click-by-click
setup. You'll build **two Shortcuts** and **two Automations**. Have your **Web app URL**
(ends in `/exec`) and your **SECRET** ready from `SETUP.md`.

---

## 1. Shortcut: "Gym Arrive"

Open the **Shortcuts** app ▸ **+** (new shortcut) ▸ name it **`Gym Arrive`**.

Add these actions in order (tap **+ Add Action**, search by name):

1. **Text**
   - Tap the text field and paste exactly (replace the secret if you changed it):
     ```
     {"action":"start","secret":"gt_REPLACE_ME"}
     ```

2. **Get Contents of URL**
   - **URL:** paste your web app URL (the `…/exec` link).
   - Tap **Show More** and set:
     - **Method:** `POST`
     - **Request Body:** `JSON`  → then change it to **File**? No — keep it simple:
       set Request Body to **Text**, and in the body field, **insert the `Text`
       variable** from step 1 (tap the body field ▸ *Select Variable* ▸ **Text**).
     - **Headers:** add one — key `Content-Type`, value `application/json`.

3. *(Optional)* **Show Notification**
   - Insert the **Contents of URL** variable as the notification text, so you get a
     "🏋️ Gym session started…" confirmation. (You can also use **Get Dictionary
     Value** → key `message` → show that instead, for a clean message.)

Tap **Done**.

> Tip: to confirm it works, run `Gym Arrive` manually once while near home — you should
> get a `started` (or `already_open`) response, then run `Gym Leave` to clean up.

---

## 2. Shortcut: "Gym Leave"

Duplicate the steps above into a new shortcut named **`Gym Leave`**, with **one change**
in the **Text** action:

```
{"action":"end","secret":"gt_REPLACE_ME"}
```

Everything else (Get Contents of URL = POST, JSON header, optional notification) is
identical.

---

## 3. Automation: "When I Arrive at the gym"

Shortcuts app ▸ **Automation** tab ▸ **+** ▸ **Create Personal Automation**.

1. Choose **Arrive**.
2. **Location:** tap **Choose**, search your **the gym** branch, drop the pin.
3. **Radius:** drag to a tight radius around the building (~100-150 m). Smaller = fewer
   false starts; too small can miss. 100 m is a good start.
4. **Time Range:** leave **Any Time** (or restrict to your usual gym hours to cut false
   triggers further).
5. **Next** ▸ add action **Run Shortcut** ▸ select **`Gym Arrive`**.
6. **Next** ▸ turn **Ask Before Running → OFF** ▸ confirm **Don't Ask**. This makes it
   fully automatic.
7. **Done**.

---

## 4. Automation: "When I Leave the gym"

Repeat step 3, but:

1. Choose **Leave** instead of Arrive.
2. Same **Location** + **Radius** as the Arrive automation.
3. Action: **Run Shortcut** ▸ **`Gym Leave`**.
4. **Ask Before Running → OFF**.
5. **Done**.

---

## Permissions (do this once)

- **Settings ▸ Privacy & Security ▸ Location Services** → on.
- Find **Shortcuts** in that list → set to **Always** (geofences need background
  location). The first time an automation fires, iOS may prompt — choose **Always
  Allow**.

## Notes & expectations

- iOS evaluates geofences in the background; arrival/leave can be delayed **1-3 min**.
  The session start/end use the moment the automation actually fires.
- If you only briefly stop near the gym, the **12-minute minimum** (server-side)
  discards it automatically — no calendar clutter.
- Visiting a different the gym branch? Add another Arrive + Leave automation for that
  location, both pointing at the same `Gym Arrive` / `Gym Leave` shortcuts.
