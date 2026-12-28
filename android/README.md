# RarerMe for Android

A Trusted Web Activity: it opens the live site full screen in the phone's own browser, so the app
updates whenever the site does and Google sign-in works (Google blocks it inside a WebView).
Android 8 and later. No libraries.

- `build-apk.sh` builds and signs it. Always use the same key, kept outside this repository, or
  phones refuse the update.
- `public/.well-known/assetlinks.json` holds that key's fingerprint. Without it on the live site,
  the app still works but shows the browser's address bar.
- Raise `versionCode` in `src/AndroidManifest.xml` for every new APK.
- The package name can't change after a Play Store release, and Play may re-sign the app: add Play's
  fingerprint to `assetlinks.json` as well.
- The `Android` workflow builds it with a throwaway key and opens it on emulators.
