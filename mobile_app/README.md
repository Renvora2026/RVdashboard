# Renvora Tech Android App (Flutter Live WebView)

Wraps the live workplace portal at `https://dashboard.renvoratech.com` for Android with:
- Persistent login (`localStorage` + JavaScript enabled)
- Native Android file/image picker support for profile pictures and chat attachments
- Branded splash screen, top loading indicator, and offline retry screen
- Android Back button WebView history navigation + exit prompt

## Run on a connected Android device / emulator
```powershell
cd mobile_app
flutter pub get
flutter run
```

## Build release APK
If `flutter doctor` reports unaccepted Android SDK licenses, run once:
```powershell
flutter doctor --android-licenses
```
Then build the APK:
```powershell
cd mobile_app
flutter build apk --release
```
The APK will be saved at `mobile_app/build/app/outputs/flutter-apk/app-release.apk`.

To point to a custom URL without editing source:
```powershell
flutter build apk --release --dart-define=PORTAL_URL=https://dashboard.renvoratech.com
```
