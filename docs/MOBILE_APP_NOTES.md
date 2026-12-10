# Qurix — Mobile App (Capacitor / Bubblewrap) Checklist

## 1. Capacitor vs Bubblewrap (গুরুত্বপূর্ণ সিদ্ধান্ত)
- **Screenshot Block (`FLAG_SECURE`) চাইলে → Capacitor APK নিতে হবে।**
  - Bubblewrap (TWA) শুধু Chrome Custom Tab চালায়, তাই OS-লেভেল Screenshot ব্লক করা যায় না।
  - Capacitor-এ টেস্ট চলাকালীন `FLAG_SECURE` ON (স্ক্রিনশট/রেকর্ডিং কালো হয়ে যাবে) এবং টেস্ট শেষে OFF করা যাবে।

## 2. Backend প্রস্তুতি (কোড লেখার সময় মাথায় রাখবে)
- **Dual Auth Support:** Express `auth.middleware.js` যেন `httpOnly` Cookie **এবং** `Authorization: Bearer <token>` হেডার—দুটোই সাপোর্ট করে (Capacitor WebView-তে Bearer token সবচেয়ে নির্ভরযোগ্য)।
- **CORS Origins (`config/cors.js`):** প্রোডাকশন ডোমেইনের পাশাপাশি Capacitor-এর অরিজিনগুলো অ্যালাউ করতে হবে:
  - `capacitor://localhost`
  - `https://localhost`
  - `http://localhost`
- **Trust Proxy:** `app.set("trust proxy", 1)` দিতে হবে (Render-এ আসল IP পাওয়ার জন্য)।
- **OTP Redirect (Zero-Proxy):** Android অ্যাপে Hosted Verify Page-এর কলব্যাকের জন্য Deep Link / App Links (`https://yourdomain.com/auth/callback`) কনফিগার করতে হবে।

## 3. Android App & Proctoring
- টেস্ট স্ক্রিনে Capacitor App plugin (`appStateChange`) দিয়ে ব্যাকগ্রাউন্ড/কল/অ্যাপ-সুইচ ধরতে হবে এবং `attempt.proctoring` আপডেট করতে হবে।
- App Icon: Android Adaptive Icon circular safe-zone প্যাডিংসহ ক্লিন PNG ব্যবহার করতে হবে।
- Push Notification (ভবিষ্যৎ): `AuthSession.fcmToken` ব্যবহার করে Firebase Cloud Messaging (FCM) কানেক্ট করা যাবে।