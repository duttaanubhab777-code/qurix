# Qurix — Mobile App (Capacitor / Bubblewrap) Checklist

## 1. Capacitor vs Bubblewrap (গুরুত্বপূর্ণ সিদ্ধান্ত)
- **Screenshot Block (`FLAG_SECURE`) ও Split-Screen Block চাইলে → Capacitor APK নিতে হবে।**
  - Bubblewrap (TWA) শুধু Chrome Custom Tab চালায়, তাই OS-লেভেল Screenshot বা Android Split-Screen/Floating Window ব্লক করা যায় না।
  - Capacitor-এ টেস্ট চলাকালীন `FLAG_SECURE` ON (স্ক্রিনশট/রেকর্ডিং কালো হয়ে যাবে) এবং টেস্ট শেষে OFF করা যাবে।
  - `client/src/utils/examSecurity.js` ইতিমধ্যেই `PrivacyScreen` ও `App` প্লাগইনের সাথে কানেক্ট করা আছে — নিচের প্লাগইনগুলো ইনস্টল করলেই অটোমেটিক কাজ করবে।

## 2. Backend প্রস্তুতি (কোড লেখার সময় মাথায় রাখবে)
- **Dual Auth Support:** Express `auth.middleware.js` যেন `httpOnly` Cookie **এবং** `Authorization: Bearer <token>` হেডার—দুটোই সাপোর্ট করে (Capacitor WebView-তে Bearer token সবচেয়ে নির্ভরযোগ্য)।
- **CORS Origins (`config/cors.js`):** প্রোডাকশন ডোমেইনের পাশাপাশি Capacitor-এর অরিজিনগুলো অ্যালাউ করতে হবে:
  - `capacitor://localhost`
  - `https://localhost`
  - `http://localhost`
- **Trust Proxy:** `app.set("trust proxy", 1)` দিতে হবে (Render-এ আসল IP পাওয়ার জন্য)।
- **OTP Redirect (Zero-Proxy):** Android অ্যাপে Hosted Verify Page-এর কলব্যাকের জন্য Deep Link / App Links (`https://yourdomain.com/auth/callback`) কনফিগার করতে হবে।

## 3. Android App & Strict Exam Lockdown Setup (Capacitor)

### A. Plugins Install (Client)
```bash
npm install @capacitor/app @capacitor-community/privacy-screen
npx cap sync android
```
- `TestRunnerPage.jsx` টেস্ট শুরু হলেই `PrivacyScreen.enable()` (`FLAG_SECURE`) চালু করে এবং টেস্ট সাবমিট বা এক্সিট হলে `PrivacyScreen.disable()` করে।
- ইনকামিং কল বা অ্যাপ ব্যাকগ্রাউন্ডে গেলে `@capacitor/app`-এর `appStateChange` (`isActive: false`) সরাসরি টেস্ট অটো-সাবমিট ট্রিগার করে।

### B. Disable Split-Screen, Small Window & PiP at Android OS Level
`android/app/src/main/AndroidManifest.xml`-এর `<activity android:name=".MainActivity" ...>` ট্যাগে নিচের ৩টি অ্যাট্রিবিউট যোগ করো:
```xml
android:resizeableActivity="false"
android:supportsPictureInPicture="false"
android:screenOrientation="portrait"
```
এতে Android OS নিজেই Qurix-কে Split-Screen বা Freeform Small Window করতে দেবে না।

### C. Extra Mobile Notes
- App Icon: Android Adaptive Icon circular safe-zone প্যাডিংসহ ক্লিন PNG ব্যবহার করতে হবে।
- Push Notification (ভবিষ্যৎ): `AuthSession.fcmToken` ব্যবহার করে Firebase Cloud Messaging (FCM) কানেক্ট করা যাবে।