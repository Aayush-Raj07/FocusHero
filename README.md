# FocusHero

FocusHero is a calm, local-first yearly time tracker. Each activity gets its own Monday-first heatmap for the selected year, with square intensity based on that activity's own daily target. Timers, manual logging, target history, streaks, evening reviews, reminders, optional count tracking with an Insights tab, and JSON/CSV backup are included.

The same React app ships as a web build and as a signed Android APK.

**Live web app:** [focushero-omega.vercel.app](https://focushero-omega.vercel.app)

## Install the Android app

**Artifact:** `FocusHero.apk` (4.2 MB, version 1.0.0)

- Requires Android 7.0 or newer (`minSdk 24`).
- Package ID: `com.focushero.app`
- Signed with a FocusHero release certificate (APK Signature Scheme v2 and v3).

### On a phone

1. Copy `FocusHero.apk` to the phone.
2. Open it and allow installing from that app/file manager when Android asks.
3. If a previous release build of FocusHero is already installed, uninstall it first — this release is signed with a different certificate than any older release build. Android will not replace an app whose signature does not match. Uninstalling also clears its local data.

### With adb

```bash
adb install FocusHero.apk
```

If a debug build is installed:

```bash
adb uninstall com.focushero.app
adb install FocusHero.apk
```

All data stays on the device. There is no account or cloud sync. Uninstalling or clearing app storage deletes the data, so export a JSON backup from **Settings → Export JSON** first. On Android the backup is written to the app cache and opened in the system share sheet so it can be saved to Files, Drive, email, etc.

### Notifications

Enable **Evening reminder** in Settings and allow notifications when prompted. FocusHero schedules the next 60 evenings and skips evenings already reviewed. Tapping a reminder opens that day's review.

Android may delay reminders if exact alarms are denied or if an OEM battery manager restricts background work. The app falls back to inexact scheduling when exact alarms are unavailable; the Settings screen states this. Notification behavior can vary by manufacturer and was verified on an emulator, not on every physical device.

## What was tested

- **54 unit tests** covering date/timezone/DST handling, heatmap levels and targets, streaks, timer splitting, backup parsing/merging/CSV, and store persistence.
- **Full browser flow** (desktop + mobile viewport): empty state, create/edit activity, targets, manual add/subtract/edit, timer start/pause/resume/stop, reload persistence, heatmap and day sheet, archive/restore/delete, settings, JSON/CSV export, duplicate-safe import, dialog closing, and responsive layout.
- **Android emulator (API 37), debug build of the same source:** create activity, log time, back-button dialog handling, timer accuracy while minimized, timer recovery after Android process death, stop-and-save, 60 reminder notifications scheduled, and a real local notification delivered while the app was closed. JSON export opened the Android share chooser and wrote the backup file; the system file picker imported a backup; imported and newly created data survived a force-stop 400 ms after saving.
- **Signed release APK:** signature verified with `apksigner`, installed cleanly on the emulator after uninstalling any older release build, and launched with the expected dark UI and empty state. The launcher icon and header brand mark use the new app icon. The release build is not debuggable, so browser-driven instrumentation is only available on the debug build.

Not verified: physical phones, every Android OEM's battery/notification behavior, and accessibility with a hardware screen reader.

## Run the web app

```bash
npm install
npm run dev
```

Open the URL Vite prints (normally `http://localhost:5173`). Data is stored in `localStorage` under `focushero.data.v1`. The web version supports downloading JSON/CSV backups; browser notifications only work while the page is open, so the in-app evening banner is the reliable web reminder.

```bash
npm test          # unit tests
npm run typecheck
npm run build
npm run preview
```

To run the browser end-to-end checks, start the preview server on port 4173 in another terminal, then:

```bash
npm run preview -- --port 4173
node scripts/functional-check.mjs
```

The script uses the installed Google Chrome via `playwright-core`.

## Build Android from source

Prerequisites: Node 20+, JDK 21, and Android SDK platform 36 with build-tools 36.0.0. On this Mac:

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
export PATH="$HOME/Library/Android/sdk/platform-tools:$PATH"

npm install
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
./gradlew assembleRelease
```

- Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk`
- Release APK: `android/app/build/outputs/apk/release/app-release.apk`
- Copy the release build to the project root as `FocusHero.apk`.

Release signing reads `android/keystore.properties` and the keystore at `android/keystore/focushero-release.keystore`. Both are gitignored and must be kept private and backed up. Losing the keystore means future updates cannot be installed over this APK.

Verify a build with:

```bash
/Users/aayush/Library/Android/sdk/build-tools/36.0.0/apksigner verify --verbose --print-certs FocusHero.apk
```

## Data and architecture

- `src/lib/` — pure domain logic: dates/timezones, heatmap levels, timers, streaks, backup import/export, native file persistence, reminders.
- `src/store/store.ts` — versioned store, activity/target/timer/log/review/settings actions, localStorage persistence.
- `src/components/` — dashboard, heatmap, activity form, day sheet, daily review, settings, dialogs.
- `android/` — Capacitor Android project, dark native theme, launcher/splash assets, notification icon, release signing.
- `src/lib/native-persist.ts` — Android-only file mirror (`/data/data/com.focushero.app/files/focushero-data.json`) because Android WebView can delay flushing localStorage. On launch the newer of the file and localStorage is used.
- Reminders use `@capacitor/local-notifications` on Android with one-shot schedules for 60 evenings, skipping reviewed dates.
- Android exports use `@capacitor/filesystem` + `@capacitor/share`; imports use the system document picker.

## Known limitations

- Local-only: no sync between devices and no account recovery. Keep JSON backups.
- One active timer at a time. Starting another activity prompts to stop and save the current one.
- Year view is read-only for past dates; edits to time are made from a day sheet. Targets can be edited with an effective date so historical intensity is preserved.
- The Android app schedules 60 days ahead and refreshes that window whenever it is opened.
- Web reminders require the page to be open; Android reminders are native but subject to OS battery and alarm restrictions.
- The release APK is self-signed, so it is suitable for direct installation, not Play Store distribution without a Play signing setup.
- The project is React + Vite + Capacitor. It is not an Expo/React Native project; an `expo.dev` build would require a separate React Native implementation.

## APK checksum

```
SHA-256  0fa72bab8ab2f2b323a7047c31ad03ebcd6e6b72eed58afed82c399edb2a9085  FocusHero.apk
```

## License

[MIT](LICENSE)
