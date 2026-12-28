# Spend Tracker

Black and white expense tracker for Android, built from bank alerts. Java shell, screens in `assets/`, no third-party libraries.

## Features
Monthly overview, search and filters, categories, charts, budgets, savings goals, recurring payments, account balances,
own-account transfer and duplicate detection, a reply-in-notification prompt for unnamed payments, cash entries, CSV export, backup, app lock, light and dark themes, AI questions.

## Build and release
`sh build.sh` builds and tests. A push to `main` publishes a release; in the app, More → Check for updates.
The workflow needs the repository secret `SIGNING_KEY` (base64 of the keystore). Never commit the keystore.

## Updates
The app checks the latest release when opened. Changes in `assets/` install by themselves, after a signature check
against the app's own key. Changes in `src/` or the manifest need a new APK: set `NATIVE` in `build.sh`.

## Sign-in
Clerk, development instance ("Spend Tracker"), email code only, no passwords. The publishable host is in
`src/com/priyanshu/spend/Clerk.java`. Session tokens carry an `email` claim. Money data stays on the phone.

## AI service
`server/index.ts` runs as a Railway Function (`bun test server` checks who it serves). Set `OPENROUTER_API_KEY` and
`OPENROUTER_MODEL` in Railway and attach a volume. Anyone signed in is served: 100 requests a day each, 1000 in all.

## Updates
The app checks the latest release when opened. Changes in `assets/` install by themselves, after a signature check
against the app's own key. Changes in `src/` or the manifest need a new APK: set `NATIVE` in `build.sh`.

## Sign-in
Clerk, development instance ("Spend Tracker"), email code only, no passwords. The publishable host is in
`src/com/priyanshu/spend/Clerk.java`. Session tokens carry an `email` claim. Money data stays on the phone.

## AI service
`server/index.ts` runs as a Railway Function (`bun test server` checks who it serves). Set `OPENROUTER_API_KEY`,
`OPENROUTER_MODEL` and `ALLOWED_EMAILS` (comma separated) in Railway and attach a volume. Signed-in people on the list
are served, 100 requests a day each, 300 in all. The install paired before the list existed keeps working.

## Updates
Screens and the bank-message rules (`assets/rules.txt`) update themselves from the signed `web.zip` in each release.
Changes under `src/` or to the manifest need a new APK (raise `NATIVE` in `build.sh`); the app installs it itself.

## Installing
The full build asks to read and receive SMS. Play Protect in India can block that when installed from a browser or file manager;
install from a computer with `adb install -r SpendTracker.apk`. The share-only build has no SMS permission.
