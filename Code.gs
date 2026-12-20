/**
 * WorkoutTracker — automatic gym session logger.
 *
 * A Google Apps Script web app, bound to a Google Sheet, that an iPhone geofence
 * automation calls when you arrive at / leave the gym. It runs as YOUR Google
 * account, so it has native access to your Calendar and the Sheet with no API
 * keys or OAuth setup.
 *
 *   POST { "action": "start", "secret": "..." }  -> creates a "Gym" calendar
 *        event + an OPEN row in the Sheet.
 *   POST { "action": "end",   "secret": "..." }  -> sets the event's end time,
 *        computes duration, finalizes the row. Visits shorter than
 *        MIN_DURATION_MIN are discarded (drive-by / geofence false start).
 *
 * Calendar times are rounded to the nearest 15 minutes (Google Calendar's native
 * snap increment) so events land cleanly on the grid; the exact geofence-fired
 * timestamps are kept in the Sheet and written into the event's description.
 *
 * Why no the gym integration: the gym has no public API (white-label
 * member app), so the iPhone geofence is the trigger. You still tap into
 * the gym as usual.
 *
 * One-time: run initSetup() from the editor once to create the Sheet tab + the
 * dedicated "Gym" calendar, then deploy as a web app (see SETUP.md).
 */

const CONFIG = {
  // CHANGE this to your own random string and use the SAME value in the iOS
  // Shortcut. This placeholder must be replaced with a real secret before use.
  SECRET: 'gt_REPLACE_ME',

  CALENDAR_NAME: 'Gym',          // dedicated calendar; auto-created if missing
  SHEET_TAB: 'Sessions',         // tab in the bound spreadsheet
  LOG_TAB: 'Log',                // one row per incoming request, accepted or not
  TIMEZONE: 'America/New_York',  // used for all date/time formatting

  EVENT_TITLE: '🏋️ Gym',  // 🏋️ Gym
  // Retitles an event whose "end" never arrived, so it can't be mistaken for a
  // real measured session when you review the calendar.
  EVENT_TITLE_ABANDONED: '⚠️ Gym (no exit detected)',
  MIN_DURATION_MIN: 12,          // shorter visits are treated as false starts
  MAX_OPEN_HOURS: 4,             // an open session older than this is abandoned
  TENTATIVE_LEN_MIN: 60,         // placeholder event length until "end" arrives
  CAL_SNAP_MIN: 15,              // calendar start/end times are rounded to this grid
};

const HEADERS = [
  'session_id', 'date', 'day', 'start_time', 'end_time',
  'duration_min', 'status', 'calendar_event_id', 'notes',
];
// 1-based column positions (must match HEADERS order).
const COL = { ID: 1, DATE: 2, DAY: 3, START: 4, END: 5, DUR: 6, STATUS: 7, EVENT: 8, NOTES: 9 };

// The event's own start/end are snapped to the 15-min grid, so both descriptions
// carry the exact geofence-fired times as the authoritative record.
function descOpen_(start) {
  return 'Auto-started by WorkoutTracker. Add your workout details here.\n\n' +
    'Arrived: ' + fmtTime_(start) + '\n\nStatus: in progress…';
}
function descDone_(start, end, durMin) {
  return 'Auto-logged by WorkoutTracker. Add your workout details here.\n\n' +
    'Actual: ' + fmtTime_(start) + '–' + fmtTime_(end) + ' (' + durMin + ' min)\n' +
    'Event times are snapped to the nearest ' + CONFIG.CAL_SNAP_MIN + ' min.';
}
function descAbandoned_(start) {
  return 'Auto-started by WorkoutTracker, but the Leave geofence never fired, so the ' +
    'end time is unknown.\n\n' +
    'Arrived: ' + fmtTime_(start) + '\n' +
    'This block is the ' + CONFIG.TENTATIVE_LEN_MIN + '-min placeholder length, NOT a ' +
    'measured duration — edit it by hand if you want an accurate record.';
}

// --- HTTP entry points -----------------------------------------------------

function doGet() {
  return json_({ ok: true, service: 'WorkoutTracker', message: 'running' });
}

function doPost(e) {
  var raw = (e && e.postData && e.postData.contents) || '';
  var action = '';
  var res;
  try {
    // iOS Shortcuts' Text action easily picks up a stray line break inside a value,
    // which is invalid JSON; control characters are never meaningful here, so drop them.
    var body = raw ? JSON.parse(raw.replace(/[\u0000-\u001f]/g, '')) : {};
    action = String(body.action || '').toLowerCase();
    if (body.secret !== CONFIG.SECRET) {
      res = { ok: false, error: 'unauthorized' };
    } else {
      var now = body.time ? new Date(body.time) : new Date();
      if (isNaN(now.getTime())) now = new Date();

      if (action === 'start') res = handleStart_(now);
      else if (action === 'end') res = handleEnd_(now);
      else res = { ok: false, error: 'unknown action: ' + action };
    }
  } catch (err) {
    res = { ok: false, error: String(err) };
  }
  logRequest_(action, raw.length, res);
  return json_(res);
}

// Every POST (including rejected ones) gets a row in the Log tab, so a visit that
// didn't log can be traced to what the phone actually sent. Never records the secret.
function logRequest_(action, bodyLen, res) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(CONFIG.LOG_TAB);
    if (!sh) {
      sh = ss.insertSheet(CONFIG.LOG_TAB);
      sh.appendRow(['received', 'action', 'body_chars', 'ok', 'result', 'detail']);
      sh.setFrozenRows(1);
    }
    sh.appendRow([
      new Date(), action || '(none)', bodyLen, res.ok,
      res.status || 'rejected', res.error || res.message || '',
    ]);
  } catch (err) {
    console.error('logRequest_ failed: ' + err);
  }
}

// --- Core logic ------------------------------------------------------------

function handleStart_(now) {
  var sheet = getSheet_();
  var cal = getCalendar_();

  closeStaleOpen_(sheet, cal, now);

  // Dedup: if a recent session is already open (geofence flapping), do nothing.
  var open = findOpenRow_(sheet);
  if (open && (now - toDate_(open.start)) / 3600000 < CONFIG.MAX_OPEN_HOURS) {
    return {
      ok: true, action: 'start', status: 'already_open',
      message: 'Session already in progress since ' + fmtTime_(toDate_(open.start)),
    };
  }

  var calStart = roundToNearest15_(now);
  var tentEnd = new Date(calStart.getTime() + CONFIG.TENTATIVE_LEN_MIN * 60000);
  var ev = cal.createEvent(CONFIG.EVENT_TITLE, calStart, tentEnd, { description: descOpen_(now) });

  sheet.appendRow([
    fmtId_(now), fmtDate_(now), fmtDay_(now), now, '', '', 'OPEN', ev.getId(), '',
  ]);

  return {
    ok: true, action: 'start', status: 'started',
    message: '🏋️ Gym session started at ' + fmtTime_(now),
  };
}

function handleEnd_(now) {
  var sheet = getSheet_();
  var cal = getCalendar_();

  // A Leave that arrives after a missed one must not close a days-old session.
  closeStaleOpen_(sheet, cal, now);

  var open = findOpenRow_(sheet);
  if (!open) {
    return {
      ok: true, action: 'end', status: 'no_open_session',
      message: 'No open gym session to close.',
    };
  }

  var start = toDate_(open.start);
  var durMin = Math.round((now - start) / 60000);
  var ev = open.eventId ? safeGetEvent_(cal, open.eventId) : null;

  if (durMin < CONFIG.MIN_DURATION_MIN) {
    if (ev) ev.deleteEvent();
    setRow_(sheet, open.rowIndex, { end: now, duration: durMin, status: 'DISCARDED (too short)' });
    return {
      ok: true, action: 'end', status: 'discarded',
      message: 'Visit too short (' + durMin + ' min) — discarded.',
    };
  }

  if (ev) {
    var calStart = roundToNearest15_(start);
    var calEnd = roundToNearest15_(now);
    if (calEnd <= calStart) calEnd = new Date(calStart.getTime() + CONFIG.CAL_SNAP_MIN * 60000);
    ev.setTime(calStart, calEnd);
    ev.setDescription(descDone_(start, now, durMin));
  }
  setRow_(sheet, open.rowIndex, { end: now, duration: durMin, status: 'LOGGED' });

  return {
    ok: true, action: 'end', status: 'logged',
    message: '✅ Gym session logged: ' + durMin + ' min (' +
      fmtTime_(start) + '–' + fmtTime_(now) + ')',
  };
}

// --- Sheet / Calendar helpers ----------------------------------------------

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CONFIG.SHEET_TAB);
  if (!sh) sh = ss.insertSheet(CONFIG.SHEET_TAB);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  return sh;
}

function getCalendar_() {
  var cals = CalendarApp.getCalendarsByName(CONFIG.CALENDAR_NAME);
  if (cals && cals.length) return cals[0];
  return CalendarApp.createCalendar(CONFIG.CALENDAR_NAME, {
    summary: 'Auto-tracked gym sessions (WorkoutTracker)',
    color: CalendarApp.Color.GREEN,
  });
}

function findOpenRow_(sheet) {
  var data = sheet.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][COL.STATUS - 1]).toUpperCase() === 'OPEN') {
      return { rowIndex: i + 1, start: data[i][COL.START - 1], eventId: data[i][COL.EVENT - 1] };
    }
  }
  return null;
}

function closeStaleOpen_(sheet, cal, now) {
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][COL.STATUS - 1]).toUpperCase() === 'OPEN') {
      var st = toDate_(data[i][COL.START - 1]);
      if ((now - st) / 3600000 >= CONFIG.MAX_OPEN_HOURS) {
        sheet.getRange(i + 1, COL.STATUS).setValue('ABANDONED (no exit)');
        // The event is still sitting on the calendar with the tentative placeholder
        // length and an "in progress…" note; flag it so it reads as unmeasured.
        var evId = data[i][COL.EVENT - 1];
        var ev = evId ? safeGetEvent_(cal, evId) : null;
        if (ev) {
          ev.setTitle(CONFIG.EVENT_TITLE_ABANDONED);
          ev.setDescription(descAbandoned_(st));
        }
      }
    }
  }
}

function setRow_(sheet, row, obj) {
  if (obj.end !== undefined) sheet.getRange(row, COL.END).setValue(obj.end);
  if (obj.duration !== undefined) sheet.getRange(row, COL.DUR).setValue(obj.duration);
  if (obj.status !== undefined) sheet.getRange(row, COL.STATUS).setValue(obj.status);
}

function safeGetEvent_(cal, id) {
  try { return cal.getEventById(id); } catch (e) { return null; }
}

// --- Formatting ------------------------------------------------------------

function toDate_(v) { return (v instanceof Date) ? v : new Date(v); }
// Rounds a Date to the nearest CONFIG.CAL_SNAP_MIN increment (calendar display only;
// duration/status math elsewhere always uses the exact, unrounded timestamps).
function roundToNearest15_(d) {
  var stepMs = CONFIG.CAL_SNAP_MIN * 60000;
  return new Date(Math.round(d.getTime() / stepMs) * stepMs);
}
function fmtId_(d) { return Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyyMMdd-HHmmss'); }
function fmtDate_(d) { return Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM-dd'); }
function fmtDay_(d) { return Utilities.formatDate(d, CONFIG.TIMEZONE, 'EEEE'); }
function fmtTime_(d) { return Utilities.formatDate(d, CONFIG.TIMEZONE, 'h:mm a'); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// --- One-time setup + manual test ------------------------------------------

/** Run once from the editor: creates the Sheet tab + the dedicated calendar. */
function initSetup() {
  var sheet = getSheet_();
  var cal = getCalendar_();
  Logger.log('Sheet tab ready: "%s"', sheet.getName());
  Logger.log('Calendar ready: "%s" (id: %s)', cal.getName(), cal.getId());
  Logger.log('Now deploy: Deploy > New deployment > Web app (Execute as: Me, ' +
    'Who has access: Anyone). Copy the /exec URL into your iOS Shortcuts.');
}

/** Simulate a full visit from the editor (start, then end ~MIN+1 min ago). */
function selfTest() {
  Logger.log(JSON.stringify(
    handleStart_(new Date(Date.now() - (CONFIG.MIN_DURATION_MIN + 1) * 60000))));
  Logger.log(JSON.stringify(handleEnd_(new Date())));
}
