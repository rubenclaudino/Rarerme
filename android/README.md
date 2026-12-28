# RarerMe for Android

A Trusted Web Activity: it opens the live site full screen in the phone's own browser, so the app
updates whenever the site does and Google sign-in works (Google blocks it inside a WebView).

- The `Android` workflow builds an unsigned release APK and opens the app on an emulator.
- Sign it outside this repository, always with the same key, or phones refuse the update:
  `zipalign -p 4 app-release-unsigned.apk a.apk && apksigner sign --ks rarerme.keystore --out RarerMe.apk a.apk`
- `public/.well-known/assetlinks.json` holds that key's fingerprint. Without it on the live site,
  the app still works but shows the browser's address bar.
- Raise `versionCode` in `app/build.gradle` for every new APK.
- `applicationId` can't change after a Play Store release, and Play may re-sign the app: add Play's
  fingerprint to `assetlinks.json` as well.
