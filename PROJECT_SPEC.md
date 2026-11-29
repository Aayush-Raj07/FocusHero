# FocusHero — Product & Build Specification

> **Purpose:** Build a minimal personal time-and-consistency tracker with a GitHub-style yearly contribution heatmap for every activity.
>
> **Primary design reference:** `FocusHero_reference.png` (the screenshot supplied with this specification). Use it as the visual direction, not as a pixel-perfect constraint. The app should preserve its clean, compact, dark dashboard.

---

## 1. Product summary

FocusHero lets one person create activities (for example Coding 💻, Piano 🎹, Japanese 🇯🇵, Drawing 🎨, and Running 🏃), set a separate daily time target for each activity, track time using an in-app timer or manual entry, and see the whole year's effort as a GitHub-style heatmap.

The key idea is that **heatmap intensity is based on the percentage of that activity's own daily target completed**, not on a universal number of minutes. Therefore, completing 30 minutes of Running against a 30-minute target should produce the same maximum-intensity square as completing 3 hours of Coding against a 3-hour target.

The app should also show a per-activity streak, send a configurable nightly reminder to review the day, and preserve historical data across years.

### Product principle

**Open the app → see yearly progress → start a timer or log time → review the day at night → close the app.**

The app is a personal progress tracker, not a full project-management system.

---

## 2. Instructions to the builder

Build a **working application**, not just a static mockup or a design preview.

1. First inspect the existing project and the capabilities of the current Freebuff environment.
2. If this is a new Freebuff Web project, prefer its supported/default full-stack setup (currently React with Convex is an appropriate default). If a project already exists, preserve its working stack unless there is a strong technical reason to change it.
3. Use the platform's available database, authentication, scheduling, and deployment features where practical. Do not add unnecessary infrastructure or paid third-party services.
4. Implement the data model and core workflows, not only the homepage. Every visible button must work.
5. Do not fill the finished product with fake sample activity data. It is fine to show a small empty-state example during first use, but real user activity must be stored separately and the user must be able to start with a clean dashboard.
6. Do not silently pretend that a browser reminder will work while the browser is fully closed if the environment does not support scheduled push notifications. Implement the best supported reminder method and clearly disclose any limitation in Settings.
7. Make the app responsive, accessible, and usable on desktop and mobile browsers.
8. After implementation, run the available build, type checks, and tests. Fix errors before considering the app complete.

### Suggested implementation approach

- **Frontend:** React + TypeScript, using the Freebuff Web-supported setup or the project's existing framework.
- **Backend and persistence:** Use the platform's built-in database/backend (Convex when using the default Freebuff Web setup). Keep all activity and time data persistent across refreshes and browser restarts.
- **UI:** Reusable activity-card, heatmap, timer, daily-log, and settings components.
- **Time handling:** Store timestamps in UTC and calculate calendar dates using the user's saved IANA timezone.
- **Local state:** Use local state for immediate UI response, but persist important changes to the database. Do not store the only copy of a timer or time log in temporary component state.
- **PWA:** Make the app installable as a Progressive Web App if the environment supports it. This is useful for a more app-like experience, but does not by itself guarantee reminders while the browser is closed.

Do not over-engineer the architecture. Prefer the smallest maintainable solution that satisfies the requirements below.

---

## 3. Visual direction and design system

### 3.1 Reference image

Use `FocusHero_reference.png` as the main visual reference. It shows:

- A nearly black, subtly warm background.
- A centered app name/logo near the top.
- A vertical stack of rounded, dark activity cards.
- Each card has an emoji, activity name, total tracked time, a small Today control, a flame/streak indicator, month labels, weekday labels, and a compact yearly heatmap.
- Each activity has its own accent color.
- The heatmap is the most visually important part of each card.

Keep this visual hierarchy. Do not redesign it into a generic analytics dashboard.

### 3.2 Suggested colors

Use these as starting values and tune them to match the reference:

| UI element | Suggested value |
|---|---|
| Main background | `#100C0D` or a similarly near-black warm tone |
| Activity card | `#292A30` |
| Card border | `#3A3B42` |
| Primary text | `#F5F5F6` |
| Secondary text | `#A5A6AD` |
| Muted text | `#777982` |
| Empty heatmap square | `#414249` |
| Today outline | `#E6E7EA` |
| Default blue activity | `#62A9E8` |
| Default green activity | `#78C99B` |
| Default purple activity | `#B59AE8` |
| Default amber activity | `#E6BD7A` |
| Default cyan activity | `#68C9CC` |

These are suggestions. Users must be able to choose a different activity color.

### 3.3 Layout and spacing

- Keep the main page centered with a comfortable maximum width (approximately 900–1000 px on large screens).
- Put the FocusHero logo/title at the top, centered as in the reference.
- Stack activity cards vertically with consistent gaps.
- Use rounded cards (approximately 16–20 px radius), subtle borders, and restrained shadows.
- Keep the card content compact. Avoid large empty header areas or oversized charts.
- The heatmap should fit the card width on desktop where possible.
- On smaller screens, keep the page one column and allow the heatmap area to scroll horizontally rather than making cells too tiny to use.
- Avoid bright gradients, glassmorphism, excessive animation, and large decorative illustrations.

### 3.4 Typography and icons

- Use a clean sans-serif font.
- Activity names should be prominent but not oversized.
- Total time and secondary labels should be smaller and muted.
- Use native emoji characters for activity icons. Do not replace them with unrelated stock images.
- Use simple line icons for controls where needed.

### 3.5 Motion

Use only small, quick transitions for hover, card actions, and timer state changes. Respect reduced-motion settings. The app must remain calm and readable without animation.

---

## 4. Main dashboard

The main dashboard is the primary and default screen. It should contain:

1. FocusHero title/logo.
2. A compact control for the selected year (default to the current year).
3. A vertical list of active activity cards.
4. An unobtrusive **Add Activity** action.
5. A small Settings entry point.

Do not add a sidebar, large analytics panel, task inbox, or separate project-management navigation in version 1.

### 4.1 Activity card layout

Each activity card should display:

- Activity emoji.
- Activity name.
- Total time recorded for the selected year (for example `192h 40m`).
- Today's total and target, when a target exists (for example `2h 15m / 3h`).
- A compact timer action (`Start` when idle; timer controls when active).
- A small Today action that opens today's log for this activity.
- A flame icon and current streak count (for example `🔥 5`). Keep the streak visible because it is part of the desired design.
- A small overflow menu (`•••`) for Edit, Archive, and Delete.
- The full-year heatmap.

Keep the card header compact. The timer and Today controls should not overpower the activity name or heatmap.

### 4.2 Active timer card state

When an activity timer is running, that activity card should show:

- A live elapsed-time display (`01:24:36`).
- Pause.
- Stop & Save.
- A clear but restrained active/running indicator.

Only one timer may run at a time across the entire app. Other activity cards should still show their normal Start action.

### 4.3 Empty dashboard

If the user has not created any activities, show a friendly, minimal empty state with one clear **Add your first activity** action. Do not show fake heatmaps or fabricated totals.

### 4.4 Add, edit, archive, and delete activities

The user must be able to:

- Create an activity.
- Change its name, emoji, color, and daily target.
- Reorder activities (drag and drop on supported devices; provide an accessible alternative such as Move up/Move down in the menu).
- Archive an activity so it disappears from the active dashboard while its history remains available.
- Permanently delete an activity only after a clear confirmation.

Archiving should be the recommended/default way to remove an activity from the dashboard. Permanent deletion must explain that the activity's time logs and heatmap history will also be deleted. Do not delete data just because an activity is archived.

---

## 5. Activity creation and daily targets

### 5.1 Activity fields

The Add/Edit Activity form should include:

| Field | Requirement |
|---|---|
| Name | Required; user-defined, e.g. Coding |
| Emoji | Required; provide an emoji picker or a simple emoji input with common suggestions |
| Color | Required; show a small curated palette plus a custom color picker if practical |
| Daily target | Optional; entered as hours and minutes or a duration input |
| Target mode | Either a daily time target or “Track without a target” |

Examples of activities and targets:

- 💻 Coding — 3 hours/day
- 🏃 Running — 30 minutes/day
- 🎹 Piano — 1 hour/day
- 🇯🇵 Japanese — 45 minutes/day
- 🎨 Drawing — 1 hour/day

There should not be a universal target shared by all activities.

### 5.2 Target-based intensity — core requirement

This is one of the most important product rules. **Do not calculate heatmap intensity from raw minutes using one global scale.** Calculate it from the percentage of the selected activity's own target completed on that date.

Formula:

```text
completionPercentage = (totalLoggedSecondsForActivityOnDate / dailyTargetSecondsForThatDate) * 100
```

Example:

| Activity | Daily target | Actual time | Completion | Heatmap |
|---|---:|---:|---:|---|
| 💻 Coding | 3 hours | 3 hours | 100% | Maximum intensity |
| 🏃 Running | 30 minutes | 30 minutes | 100% | Maximum intensity |
| 🎹 Piano | 1 hour | 30 minutes | 50% | Medium intensity |
| 🇯🇵 Japanese | 1 hour | 15 minutes | 25% | Low intensity |

Coding and Running must both show the same maximum intensity in the example above, despite their different total durations.

### 5.3 Default heatmap levels

Use five total visual states: empty plus four active intensity levels.

| Level | Completion percentage | Appearance |
|---|---:|---|
| 0 | 0% / no recorded time | Empty dark square |
| 1 | More than 0% to less than 25% | Very subtle activity color |
| 2 | 25% to less than 50% | Low intensity |
| 3 | 50% to less than 100% | Medium/high intensity |
| 4 | 100% or more | Maximum brightness / full activity color |

The exact percentage should remain available in the square's tooltip and day detail, even though the heatmap uses discrete color levels. A square must never become brighter than Level 4. More than 100% is valid and should be shown numerically (for example 150%), but its square remains at maximum intensity.

**Important examples:**

- Coding target = 180 minutes; logged = 180 minutes → 100% → Level 4.
- Running target = 30 minutes; logged = 30 minutes → 100% → Level 4.
- Running target = 30 minutes; logged = 15 minutes → 50% → Level 3.
- Coding target = 180 minutes; logged = 45 minutes → 25% → Level 2.
- Any activity with no recorded time → Level 0.

The thresholds should be centralized in one function so they can be tuned later without changing the data model.

### 5.4 Activity without a daily target

Some activities may be tracked casually without a goal. For a targetless activity:

- Any positive logged time should show a single low-intensity active color (Level 1).
- No recorded time should show Level 0.
- Show the actual duration in the tooltip and day details.
- Do not divide by zero or display `NaN`/infinity.

This keeps targetless tracking simple. A custom scale for targetless activities is not required in version 1.

### 5.5 Changing a target over time

A target change must not unexpectedly rewrite the meaning of the user's previous months.

- When the user edits a target, make the change effective from a selected date, defaulting to today.
- Store target history (effective date + target minutes) for each activity.
- Use the target that was effective on each historical date when calculating that date's percentage and heatmap level.
- Changing today's target must not retroactively change previous dates.
- Allow the user to intentionally edit a historical target only through an explicit past-date target edit.

### 5.6 Today progress label

On each activity card, show a small status such as:

- `2h 15m / 3h`
- `30m / 30m ✓`
- `1h 10m / 30m · 233%`

Keep this subtle. The heatmap should remain the main visual feature.

---

## 6. Timer system

The app must support both automatic timer tracking and manual time entry. Neither method should be mandatory.

### 6.1 Starting a timer

- Each activity card has a Start button.
- Clicking Start begins a timer for that activity immediately.
- Show the running timer on that card.
- The timer must continue to be accurate when the user navigates to another screen, refreshes the page, closes and reopens the browser, or temporarily loses focus.
- Persist the timer's state; do not rely only on a JavaScript interval or temporary component state.
- Calculate elapsed time from timestamps so a delayed browser render does not cause time drift.

### 6.2 Timer controls

A running timer must support:

- **Pause:** Stops accumulating time while preserving the session.
- **Resume:** Continues the same session.
- **Stop & Save:** Ends the session and saves the accumulated duration to the activity's time records.
- **Discard:** Cancels the current session after confirmation and does not add its time to totals.

When paused, show Resume and Stop & Save. Make the state clear.

### 6.3 Only one active timer

Only one activity timer may be running at once.

If the user presses Start on a different activity while another timer is running, show a confirmation such as:

> Coding timer is running. Stop and save Coding, then start Running?

Actions:

- Cancel — keep the current timer running.
- Stop & Save, then Start — save the current session and begin the new activity timer.

Never run two activity timers simultaneously or silently discard the first timer.

### 6.4 Timer persistence and recovery

Persist enough information to recover a running or paused timer after a refresh or browser restart.

When the app opens and detects a timer that was left running, show a small recovery notice:

> Your Coding timer is still running from 8:12 PM.

Offer:

- Continue tracking.
- Stop & Save.
- Discard session (with confirmation).

Do not silently discard the timer. Do not rely on a timer interval being active in the background; calculate elapsed time using stored timestamps.

If the device was asleep or the browser was closed, elapsed wall-clock time may be included. The recovery notice should make the start time clear so the user can correct it if needed.

### 6.5 Timer and manual logging must combine correctly

Example:

- Timer session: 2h 20m.
- User manually adds a missed session: 40m.
- Daily total: 3h.
- Coding target: 3h.
- Heatmap: 100%, Level 4.

The timer duration and manual duration must be added together exactly once. A running timer may be shown as provisional live time in today's total, but when it is saved, it must be replaced by the saved entry rather than counted again.

### 6.6 Sessions crossing midnight

Use the user's saved timezone to determine calendar dates. If a timer session crosses local midnight, split its active elapsed time across the two local dates (and across more dates if necessary). For example, 30 minutes before midnight and 30 minutes after midnight should contribute 30 minutes to each date. Paused time must not be included.

---

## 7. Manual time logging and editing

Manual logging is essential for activities the user forgot to time or completed away from the app.

### 7.1 Ways to open manual logging

- Click the Today button on an activity card.
- Click a date square in that activity's heatmap.
- Use the nightly daily-review screen.

### 7.2 Manual log form

The form should show:

- Activity name and emoji.
- Selected date.
- Existing total for that date.
- A duration input (hours and minutes).
- Quick-add buttons such as `+15m`, `+30m`, and `+1h`.
- A way to subtract time or edit/delete an existing manual entry.
- Save and Cancel actions.

Allow multiple sessions/entries for one activity on one date. The daily total is the sum of all saved timer and manual entries for that activity/date.

### 7.3 Subtracting or correcting time

The user must be able to correct an accidental over-log.

- Allow editing or deleting an individual manual entry.
- Provide a quick subtract action if practical.
- Never allow the displayed daily total to become negative.
- If subtracting more than the saved total, show a validation message rather than creating a negative total.
- Any correction should immediately update the daily total, target percentage, heatmap square, and yearly total.

### 7.4 Past dates

The user must be able to add, edit, or remove logs for previous dates. Do not limit manual logging to today only.

### 7.5 Day detail panel

Clicking a heatmap square should open a small popover, dialog, or side panel with:

- Full date (for example Sunday, 29 November 2026).
- Activity name and emoji.
- Total time logged that day.
- Daily target for that date, if configured.
- Completion percentage and intensity level.
- List of timer/manual entries for that date.
- Add, edit, and delete actions.

On mobile, use a touch-friendly bottom sheet or dialog rather than relying on hover.

---

## 8. Yearly heatmap

The yearly contribution graph is the core visual feature of FocusHero.

### 8.1 Calendar layout

- Display one square for every date in the selected calendar year.
- Use a GitHub-style grid: seven weekday rows and approximately 52 or 53 week columns.
- Use Monday as the first weekday to match the supplied reference's visible weekday labels.
- Show month labels across the top, positioned above the correct week columns.
- Show a few weekday labels on the left (for example Mon, Wed, Fri), not all seven if that makes the layout crowded.
- Leave cells before January 1 and after December 31 blank in the first/last week where needed. Do not treat those blank cells as dates.
- Handle leap years correctly.
- Keep the grid aligned consistently for every year.

### 8.2 Square behavior

- Every real date has one square.
- Color is based on that activity's own target percentage for that date.
- Each activity uses its selected accent color with level-specific shades/opacity.
- Level 0 is a neutral dark grey.
- Level 4 is the brightest/fullest version of the activity color.
- Give today's square a thin light outline, as in the reference.
- Past and future dates should be distinguishable through tooltip/date text, not confusing colors.
- Future dates should remain empty unless a user deliberately logs future-dated time (prefer preventing future manual logs in version 1).

### 8.3 Hover, click, and keyboard interaction

On desktop:

- Hovering a square shows a tooltip with date, total duration, target, and completion percentage.
- Clicking a square opens its day detail/edit panel.

On touch devices:

- Tapping a square opens the same day detail/edit panel.
- No critical information may depend on hover alone.

For accessibility:

- Heatmap squares must have accessible date labels.
- Squares must be keyboard focusable and activatable.
- Use visible focus styles.

### 8.4 Heatmap legend

Provide a very small legend such as `Less` followed by the five shades and `More`. Do not make the legend larger than the graph.

### 8.5 Year selector and historical data

- Default selected year is the current year.
- Allow switching to previous years and years with saved data.
- Allow switching to the current year easily.
- The selected year changes all activity heatmaps and yearly totals.
- Do not reset or delete records when the calendar year changes.
- Older years must remain viewable for as long as the data is stored.

---

## 9. Streaks

Keep the flame/streak number on every activity card, matching the reference.

### 9.1 Streak definition

For version 1, an activity streak means **consecutive local calendar days on which the user logged more than zero time for that activity**.

- It is not necessary to reach 100% of the daily target to keep a streak.
- A short session counts as an active day.
- A day with zero recorded time breaks the streak.
- Calculate using the user's saved timezone.
- Do not count future dates.
- Today may remain part of an ongoing streak while the day is still in progress; do not mark it broken merely because no time has been logged yet today if yesterday was active.

### 9.2 Display

- Show a flame icon and the current streak count on each card, e.g. `🔥 5`.
- If no current streak exists, show `🔥 0` or a restrained empty state.
- In the activity detail/day detail view, it is acceptable to show the longest streak as secondary information, but do not add a large streak dashboard.

### 9.3 Streak calculations

Streaks should be derived from saved daily totals rather than manually incremented counters. This prevents errors when users edit past entries.

---

## 10. Nightly reminder and daily review

The app should help the user remember to log any work that was not captured by the timer.

### 10.1 Reminder defaults

- Reminder enabled by default only if the user has opted into notifications; otherwise show a clear setup prompt.
- Default reminder time: **10:00 PM local time**.
- Allow the user to change the time.
- Allow enabling/disabling reminders.
- Use the user's saved timezone.
- Do not send multiple reminders for the same day after the user has marked that day's review complete.

Do not request browser notification permission on initial page load. Ask only after the user explicitly enables reminders.

### 10.2 Reminder message

Suggested copy:

> 🌙 How was your day? Take a minute to log your progress.

The notification should open the app directly to today's daily review when supported.

### 10.3 Daily review screen

The nightly reminder should open a simple daily review containing all active activities.

For each activity show:

- Emoji and name.
- Time already recorded today (timer + manual entries combined).
- Daily target, if one exists.
- Quick-add time controls and a manual duration input.
- A way to confirm that the shown amount is correct.

At the bottom provide:

- **Finish today's review**.
- Optionally, **Remind me later**.

Finishing the review records that the user reviewed the day. It must not automatically add time to activities or falsely mark unlogged activities as completed. An activity with no recorded time remains an empty square.

### 10.4 Reminder delivery requirements and limitations

Use the most reliable notification mechanism the current platform supports:

1. Prefer real scheduled web push notifications using a service worker, a saved push subscription, and a backend scheduler/cron job, if the Freebuff environment supports these features.
2. If the environment only supports in-app reminders or notifications while the app is open, implement that fallback and clearly explain the limitation in Settings.
3. Do not claim that a JavaScript timeout or a browser tab left open will reliably send a reminder when the browser is fully closed.
4. If notification permission is denied or unsupported, keep the daily review available in the app and show a non-intrusive reminder when the app is next opened after the selected reminder time.

The app must remain usable even when notifications are unavailable.

---

## 11. Settings

Keep Settings compact and focused. Include:

- Reminder on/off.
- Reminder time.
- Notification permission/status and a clear explanation of delivery support.
- Timezone (default to the device's detected timezone; allow changing it).
- Week starts on Monday (fixed in version 1 to match the reference; configurable later only if needed).
- Export data (CSV and JSON).
- Import/restore JSON backup, with duplicate handling and confirmation.
- Theme: dark by default. A light theme is not required for version 1.

Do not add unnecessary account/profile customization.

---

## 12. Data model and persistence

Use a persistent database supported by the current Freebuff project. The following is a conceptual data model; adapt naming/types to the chosen backend without losing the behavior.

### 12.1 Activity

```ts
type Activity = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  sortOrder: number;
  createdAt: number;       // UTC timestamp
  updatedAt: number;       // UTC timestamp
  archivedAt: number | null;
  deletedAt?: number | null;
};
```

### 12.2 Target history

```ts
type ActivityTarget = {
  id: string;
  activityId: string;
  effectiveFromDate: string; // YYYY-MM-DD in user's timezone
  targetMinutes: number | null; // null means no daily target
  createdAt: number;
};
```

There should be one target value effective for each activity/date. When a target changes, add a new dated target record instead of overwriting the old history.

### 12.3 Time entries

```ts
type TimeEntry = {
  id: string;
  activityId: string;
  localDate: string;          // YYYY-MM-DD in user's timezone
  durationSeconds: number;    // positive duration for a normal entry
  source: "timer" | "manual" | "adjustment";
  timerSessionId?: string;
  note?: string;
  createdAt: number;          // UTC timestamp
  updatedAt: number;          // UTC timestamp
};
```

If using adjustment records, store the signed adjustment separately or use a dedicated signed adjustment field/type. Validate that the effective daily total never becomes negative. Keep the record history understandable and avoid double-counting.

### 12.4 Timer session

```ts
type TimerSession = {
  id: string;
  activityId: string;
  status: "running" | "paused" | "saved" | "discarded";
  startedAt: number;             // UTC timestamp
  lastResumedAt: number | null;  // UTC timestamp while running
  accumulatedSeconds: number;    // completed active segments before current run
  pausedAt: number | null;       // UTC timestamp while paused
  endedAt: number | null;        // UTC timestamp after stop/save
  createdAt: number;
  updatedAt: number;
};
```

Only one session may have `status === "running"` across the user's activities. Enforce this in the backend/data layer as well as the UI.

### 12.5 Daily review

```ts
type DailyReview = {
  id: string;
  localDate: string;       // YYYY-MM-DD in user's timezone
  reviewedAt: number;      // UTC timestamp
};
```

### 12.6 User settings

```ts
type UserSettings = {
  timezone: string;              // IANA name, e.g. Asia/Kolkata
  reminderEnabled: boolean;
  reminderTime: string;          // HH:mm local time, default "22:00"
  notificationPermission?: string;
  notificationSubscription?: unknown;
};
```

Store the user's timezone explicitly. Do not assume that the device is permanently in one timezone.

### 12.7 Derived values

Do not store values that can be safely derived unless there is a clear performance reason. Derive:

- Daily total per activity.
- Daily target percentage.
- Heatmap intensity level.
- Yearly total time.
- Current streak and longest streak.

This ensures that correcting a past time entry updates the graph and streak correctly.

---

## 13. Timezone, date, and accuracy rules

Date and time handling must be consistent throughout the app.

- Save timestamps in UTC.
- Save the user's IANA timezone in settings.
- Derive each `localDate` using that timezone.
- Use local calendar dates for heatmap positions, daily targets, streaks, and reminders.
- Handle daylight-saving changes if the user selects a timezone that observes them.
- Do not use the server's timezone to decide which day a time entry belongs to.
- Timer elapsed time must be calculated from timestamps and persisted state, not by assuming that a browser interval fires exactly once per second.
- Round/display durations in minutes for normal summaries, but retain seconds internally for timer accuracy.

---

## 14. Export, import, and data safety

### 14.1 Automatic saving

- Save activity changes automatically after a successful action.
- Save timer state on start, pause, resume, and stop.
- Save manual entries and corrections immediately after confirmation.
- Refreshing the page must not erase data.
- Show a clear error if a save fails; do not silently pretend it succeeded.

### 14.2 Export

Provide:

- JSON backup containing activities, target history, time entries, timer history (excluding any live secret/token), settings, and daily-review records.
- CSV export of time entries with activity name, date, duration, source, and note.

### 14.3 Import

- Allow restoring a JSON backup.
- Validate the file structure before importing.
- Show a confirmation summary before changes are applied.
- Prevent accidental duplicate activities/time entries when importing the same backup twice (use stable IDs or a documented merge strategy).
- Never silently overwrite newer data.

### 14.4 Delete safety

- Archive should preserve all history.
- Permanent deletion must require confirmation and explain the consequences.
- If practical, offer an export reminder before permanent deletion.

---

## 15. Responsiveness and accessibility

### Desktop

- Match the supplied reference most closely.
- Use a centered, medium-width dashboard.
- Keep cards and grids compact enough to see several activities without excessive scrolling.

### Mobile

- Use a single-column card layout.
- Keep buttons large enough to tap.
- Allow horizontal scrolling inside the heatmap region if necessary.
- Use a bottom sheet/dialog for date details and daily review.
- Do not make the user horizontally scroll the entire page just to see one card.

### Accessibility

- Use semantic buttons and form labels.
- Every icon-only control must have an accessible label and a visible tooltip/accessible name.
- Ensure text contrast is readable on dark backgrounds.
- Do not communicate intensity through color alone: tooltips and date details must include the duration and percentage.
- Provide keyboard support for dialogs, menus, activity reordering, and heatmap squares.
- Respect reduced-motion preferences.

---

## 16. Error handling and important edge cases

Handle these cases explicitly:

1. **No activities:** Show the empty state and Add Activity action.
2. **No target:** Use the targetless activity behavior; never divide by zero.
3. **More than 100%:** Show the true percentage/duration; cap only the visual intensity at Level 4.
4. **Timer is already running:** Do not start a second timer.
5. **Switching activities:** Ask to stop/save the old timer before starting the new one.
6. **Browser refresh/reopen:** Recover the saved timer state and offer clear actions.
7. **Timer crosses midnight:** Split time across local calendar dates.
8. **Manual correction:** Update totals, percentages, heatmap, and streak immediately.
9. **Target changes:** Preserve historical target values using effective dates.
10. **Leap year:** Generate the correct number of date cells.
11. **Timezone changes:** Apply the newly selected timezone going forward; do not silently rewrite old entry dates. If a user intentionally changes timezone, keep the original local-date record or provide a clear migration choice.
12. **Notification permission denied:** Keep in-app review available and explain the limitation.
13. **Archived activity:** Keep its past heatmap/time data accessible, but remove it from the active dashboard.
14. **Permanent deletion:** Require confirmation and delete related records consistently.
15. **Database/save failure:** Show an error and allow retry; do not show an unpersisted value as permanently saved.
16. **Subtracting too much time:** Reject the action with a clear message; never display a negative daily total.
17. **Future date:** Do not allow accidental future time logging in version 1.
18. **Empty daily review:** The user may finish reviewing a day without adding any time; do not invent activity.

---

## 17. What is intentionally out of scope for version 1

Do not build these unless the core app is already complete and stable:

- Social features, friends, followers, or shared activity feeds.
- Leaderboards or public profiles.
- AI coaching or AI-generated productivity advice.
- Projects, subtasks, deadlines, kanban boards, or complex task management.
- Mandatory Pomodoro or focus sessions.
- XP, coins, achievements, and gamification systems beyond the simple activity streak.
- Complicated analytics dashboards or excessive charts.
- Calendar integrations.
- Automatic activity detection.

The app should stay focused on activity time, consistency, and yearly visual progress.

---

## 18. Acceptance criteria — definition of done

The app is not complete until all applicable items below work.

### Dashboard and activities

- [ ] The dashboard visually follows the supplied reference.
- [ ] The user can add an activity with name, emoji, color, and optional daily target.
- [ ] The user can edit and reorder activities.
- [ ] The user can archive an activity without losing history.
- [ ] Permanent deletion requires confirmation.
- [ ] The dashboard shows yearly total time, today's progress, flame streak, and heatmap for each active activity.

### Target and heatmap

- [ ] Heatmap intensity uses the percentage of that activity's own daily target.
- [ ] Coding 3h/3h and Running 30m/30m both produce Level 4.
- [ ] 50% completion produces Level 3 under the default thresholds.
- [ ] More than 100% keeps the true percentage but does not exceed Level 4 visually.
- [ ] A targetless activity uses the targetless rule and never divides by zero.
- [ ] Changing a target does not rewrite older dates.
- [ ] The graph includes the correct dates for the selected year, including leap years.
- [ ] Today has a visible outline.
- [ ] Hover/tap on a square reveals the date and time details.
- [ ] Clicking/tapping a square opens an editable day detail view.

### Timer

- [ ] Start, Pause, Resume, Stop & Save, and Discard work.
- [ ] Only one timer can run at a time.
- [ ] Switching activity asks to stop/save the previous timer.
- [ ] Timer state survives refresh and browser restart.
- [ ] Timer duration is calculated from timestamps, not only a foreground interval.
- [ ] A timer crossing midnight allocates time to the correct local dates.
- [ ] Saved timer time is not double-counted in the daily total.

### Manual logging and review

- [ ] The user can add time manually to today and past dates.
- [ ] The user can add multiple entries to the same activity/date.
- [ ] The user can edit, delete, and subtract/correct time.
- [ ] The user cannot create a negative daily total.
- [ ] Timer and manual time combine into one daily total.
- [ ] The nightly daily review shows all active activities and their current totals.
- [ ] Finishing a review does not invent time or automatically mark activities as completed.

### Streak and reminders

- [ ] Every activity card shows its current flame streak.
- [ ] Streak is based on consecutive days with more than zero recorded time, not target completion.
- [ ] Editing past entries recalculates the streak correctly.
- [ ] Reminder time is configurable, defaulting to 10:00 PM local time.
- [ ] Reminder can be enabled/disabled.
- [ ] Reminder delivery limitations are accurately explained.
- [ ] A completed daily review prevents repeated reminders for that same day where the scheduler supports this.

### Persistence and usability

- [ ] Data remains after refresh and browser restart.
- [ ] Data export to JSON and CSV works.
- [ ] JSON import validates and avoids accidental duplicates.
- [ ] The app works on desktop and mobile.
- [ ] There are no dead buttons, broken core flows, console errors, or fake success messages.
- [ ] Build/type checks and available tests pass.

---

## 19. Suggested build order

Implement in this order so the product becomes usable early:

1. **Foundation:** Project setup, persistent database, app shell, dark theme, responsive layout.
2. **Activities:** Create/edit/archive/delete/reorder activities; emoji and color picker; daily target.
3. **Heatmap:** Year grid, target-based intensity calculation, tooltips, click-to-view/edit date.
4. **Manual logging:** Daily entries, quick-add, edit, subtract, and historical date support.
5. **Timer:** Start/pause/resume/stop/discard, persistence, switching confirmation, midnight handling.
6. **Streaks and totals:** Derive yearly totals and current streak from saved entries.
7. **Daily review and reminders:** Nightly review flow, configurable reminder, supported notification delivery.
8. **Data safety:** Export/import, archive/delete safeguards, error states.
9. **Polish and tests:** Mobile layout, keyboard/accessibility checks, edge cases, and final visual refinement.

Do not spend time adding out-of-scope features before the core flows work.

---

## 20. Final instruction

Build FocusHero as a calm, minimal, dependable personal progress tracker. The yearly heatmaps should be the visual center of the product. The timer and manual logging should make recording time effortless. Per-activity daily targets should make the color intensity fair across activities with very different durations. Streaks should reward consistency without requiring the target to be completed every day.

When finished, provide a brief implementation summary, explain how reminders work in the chosen environment (including any browser-closed limitation), and list any features that could not be implemented because the platform does not support them. Do not claim a feature works unless it has been implemented and tested.
