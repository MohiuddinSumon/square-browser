# Google Play Store Publishing Guide

This guide will help you prepare SquareBrowser for publication on the Google Play Store.

## Prerequisites

1. **Google Play Developer Account**
   - Sign up at https://play.google.com/console
   - One-time registration fee: $25 USD
   - Complete account verification

2. **Production Keystore**
   - Required for signing release builds
   - **IMPORTANT**: Keep this secure and backed up!

## Step 1: Generate Production Keystore

### Generate the Keystore

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore openbrowser-release.keystore -alias openbrowser-key -keyalg RSA -keysize 2048 -validity 10000
```

You'll be prompted for:
- Keystore password (save this securely!)
- Key password (can be same as keystore password)
- Your name and organization details

**CRITICAL**: 
- Store the keystore file securely (NOT in the repository)
- Back up the keystore to multiple secure locations
- Document the passwords in a secure password manager
- If you lose the keystore, you cannot update your app on Play Store!

### Create keystore.properties

Create `android/keystore.properties` (this file is gitignored):

```properties
storePassword=your-store-password-here
keyPassword=your-key-password-here
keyAlias=squarebrowser-key
storeFile=../squarebrowser-release.keystore
```

**Note**: The `storeFile` path is relative to the `android/` directory.

## Step 2: Build Release AAB

Build the Android App Bundle (AAB) for Play Store:

```bash
cd android
./gradlew bundleRelease
```

The AAB will be located at:
```
android/app/build/outputs/bundle/release/app-release.aab
```

## Step 3: Prepare Store Listing

### Required Assets

1. **App Icon**: 512x512px PNG
   - Location: `assets/icon.png`
   - Verify it's exactly 512x512px

2. **Feature Graphic**: 1024x500px PNG
   - Ready to upload: `docs/store/feature-graphic.png`

3. **Screenshots**:
   - Phone: `docs/store/en-*.png` and `docs/store/bn-*.png` (1080x1920, in order)
   - 7-inch tablet: `docs/store/tablet-7in/` (1080x1920). 10-inch tablet: `docs/store/tablet-10in/` (1440x2560)
   - They show the real screens drawn by the web build. Retake them on a phone if the app looks different there.
   - Upload them together with the release that contains this design, not before.

4. **Title** (30 characters max): `SquareBrowser: Daily Web Limit`

5. **Short description** (80 characters max):
   ```
   A browser with a daily time limit, site blocking and history you can't delete.
   ```

6. **Full description** (4000 characters max). Plain text only: Play shows `**bold**` as asterisks. Don't add keyword lists or hashtags; Play's metadata policy treats them as spam.
   ```
   SquareBrowser is an accountability browser for Android. It limits how long you spend online each day, blocks the sites you want to avoid, and keeps an honest record of where you browse. Everything stays on your phone.

   DAILY TIME LIMIT
   Choose how long you want to browse each day. The time left shows beside the address bar, and the browser stops you when it runs out.

   STRICT MODE
   When your time is up, the browser stays locked until midnight. This is on when you set your first limit. Turn it off if you want to be able to ask for 10 more minutes, up to three times a day.

   ADULT SITES BLOCKED FROM THE START
   About 950,000 adult sites are blocked using a list stored on your phone. If a page isn't on the list but its words look adult, you get a warning first. SafeSearch is on for Google, Bing, DuckDuckGo, Brave and Yahoo. No filter catches everything, and you can turn both off in Settings.

   BLOCK WEBSITES AND SET SCHEDULES
   Make your own list of sites to stay away from. Pause browsing while you sleep, study or pray.

   HARD TO UNDO
   With the commitment lock, making a limit weaker takes 24 hours, or a PIN that a friend keeps. Making it stricter works right away.

   PERMANENT HISTORY
   Your history can't be deleted inside the app, and there is no incognito mode. Knowing the record is there helps you browse with intention. You can send a weekly summary to someone you trust, whenever you choose.

   SEE WHERE YOUR TIME GOES
   See how much time you spend on each site, day by day.

   PRIVATE BY DESIGN
   - No account, no servers, no ads, no analytics and no tracking
   - Your history and settings stay on your phone
   - The code is open source, so you can check these claims yourself

   EVERYDAY BROWSING
   - Tabs, bookmarks, downloads and pull to refresh
   - Ads, pop-ups and trackers blocked
   - Audio that keeps playing in the background
   - Fullscreen video with landscape rotation
   - Dark mode for the app and for web pages
   - Desktop site mode
   - Google, DuckDuckGo, Bing or Brave search
   - Import and export bookmarks, export history
   - English, Bengali, Russian, Polish and German

   WHO IT IS FOR
   People who want to cut down on screen time, avoid certain sites, build healthier browsing habits, or hold themselves accountable, without handing their data to anyone.

   GOOD TO KNOW
   SquareBrowser limits browsing inside SquareBrowser. It doesn't control other browsers or apps. Make it your default browser to get the most from it.

   Questions or feedback? Visit https://squarebrowser.com or open an issue on GitHub.
   ```

7. **Bengali listing (bn-BD)**. Have a native speaker read it before publishing.
   Title: `SquareBrowser: দৈনিক সীমা`
   Short description:
   ```
   দৈনিক সময়সীমা, সাইট ব্লক আর স্থায়ী হিস্ট্রিসহ ফ্রি ব্রাউজার। বিজ্ঞাপন নেই।
   ```
   Full description:
   ```
   SquareBrowser একটি ফ্রি ব্রাউজার, যাতে দৈনিক সময়সীমা আছে। দিনে কতক্ষণ অনলাইনে থাকবেন, আপনিই ঠিক করুন। অ্যাপ সময় গোনে, কোথায় গেল দেখায়, আর সময় শেষ হলে থেমে যায়।

   দৈনিক সীমা
   ৩০ মিনিট, ১ ঘণ্টা বা আপনার পছন্দমতো সময় বেছে নিন।

   স্ট্রিক্ট মোড
   সময় শেষ হলে রাত ১২টা পর্যন্ত ব্রাউজার বন্ধ থাকে। প্রথম সীমা ঠিক করার সময় এটি চালুই থাকে। বন্ধ করলে দিনে সর্বোচ্চ তিনবার ১০ মিনিট করে বাড়ানো যায়।

   ওয়েবসাইট ব্লক ও সময়সূচি
   যেসব সাইটে বারবার চলে যান, সেগুলো ব্লক করুন। ঘুম, পড়াশোনা বা নামাজের সময় ব্রাউজিং বন্ধ রাখুন।

   প্রাপ্তবয়স্কদের সাইট শুরু থেকেই ব্লক
   প্রায় সাড়ে ৯ লাখ সাইটের তালিকা আপনার ফোনেই থাকে। সার্চে SafeSearch-ও চালু থাকে। কোনো ফিল্টারই সবকিছু ধরতে পারে না। চাইলে Settings থেকে দুটোই বন্ধ করা যায়।

   স্থায়ী হিস্ট্রি
   অ্যাপের ভেতর থেকে হিস্ট্রি মোছা যায় না, ইনকগনিটোও নেই।

   সব তথ্য আপনার ফোনে
   কোনো অ্যাকাউন্ট, সার্ভার, বিজ্ঞাপন বা অ্যানালিটিক্স নেই। কোড সবার জন্য খোলা।
   ```

8. **What's new** (500 characters max per language), for the release with the 950,000-site filter:
   ```
   <en-US>
   • Adult sites are now blocked by default: about 950,000, using a list on your phone
   • A warning for pages that look adult but aren't on the list
   • SafeSearch is on by default
   • The address bar is now at the bottom and hides while you scroll
   • New popups with clearer buttons
   • Tabs open with one tap, and the app starts faster

   Choices you already saved don't change. You can change all of this in Settings.
   </en-US>
   <bn-BD>
   • প্রাপ্তবয়স্কদের প্রায় সাড়ে ৯ লাখ সাইট এখন শুরু থেকেই ব্লক থাকে
   • তালিকায় নেই, কিন্তু দেখে তেমন মনে হয়, এমন পেজে সতর্কবার্তা
   • SafeSearch শুরু থেকেই চালু
   • ঠিকানার ঘর এখন নিচে, স্ক্রল করলে লুকিয়ে যায়
   • নতুন চেহারার পপ-আপ, আর এক চাপেই ট্যাব খোলে

   আগে যা বেছে রেখেছেন, তা বদলাবে না। সবই Settings থেকে বদলানো যায়।
   </bn-BD>
   ```

### After publishing: find out what works

- **See where installs come from.** Links on squarebrowser.com carry a campaign name (`home-hero`, `guide-block-nav`, `block-cta`...). Play Console shows them under Grow users > Store analysis, by UTM source and campaign.
- **Watch the store conversion rate** before and after the new listing. If many people visit and few install, change the first screenshot. If few people visit, work on search and links.
- **Test one thing at a time** with a store listing experiment, starting with the first screenshot.
- **Google Search Console**: verify squarebrowser.com and submit `https://squarebrowser.com/sitemap.xml`.
- **Answer every review**, and ask happy users to rate. The app has Settings > Rate on Google Play. Never offer anything for a rating; Play forbids it.
- **Tell people where they already ask**: r/nosurf, r/digitalminimalism, Product Hunt (`PRODUCT_HUNT_GUIDE.md`), F-Droid, AlternativeTo and Bangla tech groups. Say that you made it.
- **Only publish real testimonials**, with permission.

### App Information

- **App Name**: SquareBrowser
- **Category**: Tools or Productivity
- **Content Rating**: Complete the questionnaire in Play Console
- **Privacy Policy URL**: 
  - Host your Privacy Policy online (GitHub Pages, website, etc.)
  - Or use: `https://github.com/MohiuddinSumon/square-browser/blob/main/screens/PrivacyPolicyScreen.js`
- **Terms of Service URL**: Same as Privacy Policy
- **Support Email**: Your support email address
- **Website**: Optional (GitHub repo URL works)

## Step 4: Data Safety Section

In Play Console, complete the Data Safety section:

1. **Data Collection**: 
   - Select "No, we don't collect any user data"
   - This is accurate for SquareBrowser

2. **Data Sharing**:
   - Select "No, we don't share user data"

3. **Security Practices**:
   - Data encryption in transit: Not applicable (no data transmission)
   - Data encryption at rest: Yes (local device storage)

## Step 5: Upload to Play Console

1. Go to https://play.google.com/console
2. Create a new app
3. Fill in all required information
4. Upload the AAB file
5. Complete store listing
6. Set pricing (Free)
7. Submit for review

## Step 6: Testing

Before submitting:

- [ ] Test the release AAB on multiple devices
- [ ] Test all core features
- [ ] Test light and dark modes
- [ ] Verify no crashes or errors
- [ ] Check that Privacy Policy and Terms are accessible

## Version Management

When updating the app:

1. Update version in `app.json`:
   ```json
   "version": "1.0.1"
   ```

2. Update version in `android/app/build.gradle`:
   ```gradle
   versionCode 2
   versionName "1.0.1"
   ```

3. Update `CHANGELOG.md`

4. Build new AAB and upload to Play Console

## Troubleshooting

### "Keystore file not found"
- Ensure `keystore.properties` exists in `android/` directory
- Check that the `storeFile` path in `keystore.properties` is correct

### "Signing config not found"
- Make sure `keystore.properties` is properly formatted
- Verify all required fields are present

### Build fails
- Clean build: `cd android && ./gradlew clean`
- Ensure all dependencies are installed: `npm install`
- Check that Android SDK is properly configured

## Security Reminders

- **NEVER** commit `keystore.properties` or `*.keystore` files to git
- **ALWAYS** back up your production keystore
- Store keystore passwords securely
- If keystore is lost, you cannot update your app - you'll need to create a new Play Store listing

## Additional Resources

- [Google Play Console Help](https://support.google.com/googleplay/android-developer)
- [React Native Signing Guide](https://reactnative.dev/docs/signed-apk-android)
- [Android App Bundle Guide](https://developer.android.com/guide/app-bundle)
