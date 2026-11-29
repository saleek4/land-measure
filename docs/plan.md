# Land Alavu: plan for cloud, Android and Play Store

Decided with Saleek (2026-11-29). Same recipe as the Gajjanji app, but the app stays the web code we have.

## Decisions
- **App**: keep `src/index.src.html` as the one source. Android app = **Capacitor** wrap of the built `index.html` (not a rewrite in Expo / React Native). The iPhone Home Screen web app keeps working from the same code.
- **Backend**: **Supabase** (not Firebase). Email-code login, one table `plots`, writes only through two SQL functions. Plain `fetch`, no SDK.
- **Priorities** (all four): cloud sync + login, Android app + Play Store, new measuring tools, more edit tools.
- Never rename the repo or change the Pages URL (hard rule 1 in CLAUDE.md).

## What we copy from Gajjanji
| Gajjanji | Land Alavu |
|---|---|
| Supabase, row level security, writes through RPC only | `supabase/migrations/0001_plots.sql` (`plot_put`, `delete_my_account`) |
| Email code (OTP) login, reviewer password login | `#acCode` / `#acC` / `#acVer`; folded "Sign in with a password (test accounts)" for the Play reviewer |
| In-app account deletion + web delete-account page | `#acDel` in Settings; `privacy.html` and `delete-account.html` (to write) |
| SQL files the owner runs by hand | the owner runs `supabase/migrations/*.sql` in the SQL Editor; nothing runs by itself |
| GitHub Actions builds the app | `.github/workflows/android.yml` (to write): builds a debug APK and a signed AAB |
| Keys: only the public key in the app | `SB.url` + publishable key only. Never the secret / service_role key or the DB password |
| Closed test, 12+ testers for 14 days | start finding testers early (see Play Store) |

## Accounts and cost
| What | Plan | Cost |
|---|---|---|
| Supabase | Free. Pick region **Mumbai (ap-south-1)**. A free project pauses after a week without use: press Restore in the dashboard | free (Pro is 25 USD/month if users grow) |
| GitHub (repo, Pages, Actions) | Free | free |
| Google Play Console | Personal developer account | 25 USD once |
| Custom e-mail sender (SMTP) | Needed before real users: Supabase's built-in mail sender is for testing only and has a very low hourly limit | free tiers exist (ask which one Gajjanji uses and reuse it) |
| Domain | Not needed: privacy and delete-account pages live on GitHub Pages in this repo | free |

## Who does what
**Saleek (only he can):**
1. Create a Supabase project (name `land-alavu`, region Mumbai). Send Claude the **Project URL** and the **publishable key**. Never send the secret key or the database password.
2. Supabase dashboard, SQL Editor: paste `supabase/migrations/0001_plots.sql`, Run.
3. Authentication, Email: turn "Email OTP" on and edit the "Magic link" / "Confirm signup" templates so the mail shows `{{ .Token }}` (the 6-digit code) instead of only a link. Set the code length to 6.
4. Authentication, Users: add one test user with a password (the Play reviewer account). Give the e-mail and password to Claude only when filling the Play Console form.
5. Google Play Console account (25 USD). Pick a shared Gmail for the developer account.
6. GitHub repo, Settings, Secrets and variables, Actions: add the signing secrets (Claude will say which names and how to make the keystore). **Keep a copy of the keystore file and its password outside GitHub: losing it means no more updates.**
7. Find 12 or more testers (Gmail addresses) before the closed test starts.

**Claude (in this repo):**
- Cloud sync code and tests (done in v31, dormant until step 1 is done), `privacy.html`, `delete-account.html` (done; need your contact e-mail), in-app About + "not a legal survey" note (done).
- Capacitor config, `www/` build script, Android permission, back-button and share handling, the Actions workflow (all written; the first real build runs in GitHub Actions and may need small fixes).
- Store texts (English + Malayalam), screenshots list, Data safety answers.
- New measuring tools and edit tools (web app first, so the iPhone gets them too).

## Order of work
1. Cloud sync with Supabase (code, SQL, tests). Switch on when step 1 above is done.
2. Capacitor scaffold + Actions workflow. First test APK installed by hand on an Android phone.
3. Privacy and delete-account pages, About / disclaimer.
4. Measuring tools (done in v31): a corner from two tape lengths, KML / GeoJSON import, measure a GPS corner again and average.
5. Edit tools: "Edit" on a saved plot (replaces it in place, done in v31); more gaps to find by walking every screen.
6. Play Store listing, internal test, closed test (14 days), production.

## What cannot be tested here
- Real GPS, touch on a real phone, real Esri tiles, iOS share sheet.
- Real Supabase: tests use a mock that behaves like Supabase's auth and PostgREST. The SQL file has not been run on a real database yet.
- Android build: there is no Android SDK or network in this workspace. The first real build happens in GitHub Actions.

## Android app: what to know (written before the first real build)
- **Capacitor 8** (Android target SDK 36, needs Node 22+, Java 21). Google Play requires new apps and updates to target Android 16 (API 36) from 31 Aug 2026, so the older Capacitor 7 (API 35) is not enough. `package.json` and the workflow already use 8.x and Node 22.
- **The Android app has its own storage.** It runs from `https://localhost` inside the app, so plots saved in the iPhone Home Screen app or in a browser are NOT there. Move them with Settings > Back up all plots (file) and Import, or with the account (cloud sync).
- **Files and sharing**: the backup, KML, GeoJSON, PDF and PNG buttons go through `nativeShare()` (writes to the app cache, opens the Android share sheet). Written, not run on a phone.
- **Back button**: `androidBack()` closes a sheet or the sketch screen first, steps back from a plot page or a map mode, goes to Home, and leaves the app from Home. Fake-Capacitor test: `tests/android_bridge_test.js`.
- **GPS**: location permissions are added to the manifest by `scripts/android-patch.js`; Capacitor's WebView asks Android for the permission when the page asks for the location.
- **To check on a real Android phone** (cannot be tested here): header and bottom bar are not hidden under the status / navigation bars (Capacitor 8 is edge-to-edge; if they are, add inset padding with the variables Capacitor gives), the satellite map and pinch zoom feel right, GPS permission prompt, taking a photo of a point (the file picker may only offer the gallery; a CAMERA permission would be needed for a direct camera button), share sheet, back button.
- **Icons**: `assets/` holds the 1024 px icon pieces (`@capacitor/assets` makes the Android icons in the build); `store/icon-512.png` is the Play Store icon. Feature graphic (1024 x 500) and phone screenshots still to make.
- **Before the Play Store**: put your contact e-mail in `privacy.html` and `delete-account.html` (they say `__CONTACT_EMAIL__` now), then use their web addresses (`https://saleek4.github.io/land-measure/privacy.html` and `.../delete-account.html`) in the Play Console forms.

## Risks to settle before a public release
- **Esri World Imagery tiles**: check Esri's terms for a published app, or switch to a licensed provider / API key.
- **Nominatim** (OpenStreetMap search): its policy forbids app-wide heavy use. Use a proper geocoding provider for a public app.
- **Privacy policy**: location is used on the phone only; the optional account stores plots (and e-mail). Photos stay on the phone.
- **Accuracy claims**: phone GPS is about 2 to 5 m. The app must keep saying it is not a legal survey.
- **Name**: "Land Alavu" had only a quick web search, not a trademark or Play Console check.
- **Closed test rule**: a new personal account needs 12+ testers for 14 days before production. Check the current Play Console rules when starting.
- **Lost keystore**: keep a copy of it and the password somewhere safe (outside GitHub).

## Later: AR distance tool (decided 2026-11-29, not started)
Goal: a "Measure distance with the camera" button like Apple's Measure app, feeding the length into Sketch / "2 lengths" / tape lists.
- The web app cannot do it (iOS Safari gives no ARKit; WebXR is not on iPhone). It needs the native apps.
- Apple's Measure app has no way to send a result to another app (no share-back API that I know of); a third-party app has to use ARKit itself (raycast / LiDAR depth on Pro iPhones).
- Android: ARCore hit-test (distance from camera to a point) with the Depth API where the phone supports it (depth is best 0.5 to 5 m).
- Plan: one small Capacitor plugin per platform (Swift + ARKit, Kotlin + ARCore) that returns the distance between two tapped points; the web code only gets a number. iPhone native app needs a Mac and the Apple Developer programme (about 99 USD / year), so it comes after the Android release.
- Short range only (a few metres, drifts over longer walks): use it for offsets and corner fixes, not for whole boundaries. Keep the honest accuracy wording.

## Accuracy roadmap (decided 2026-11-29)
Done in v32: best fit of GPS / map points and tape lengths together (`netAdjust`), with outlier flags.
Next, in this order:
1. **Match to a known point** (web): the user stands on a spot they can also see on the satellite picture (gate, wall corner) and says "this is here"; the app measures the offset between the GPS reading and the picture and offers to shift map-placed points (Esri imagery can be a few metres off).
2. **Weight bad GPS readings down automatically** (web): corners with a poor reading or a big disagreement between two runs count less in the best fit.
3. **Camera mark / AR distance** (native apps): see the AR section above; the camera gives distance and direction from where you stand, GPS gives where you stand.
4. **External RTK GNSS receiver over Bluetooth** (native Android first): the only way to centimetre level. iPhone Safari has no Bluetooth access, so web iPhone cannot do it. Needs a correction source (a base station or an NTRIP service): check what is available in Kerala before promising anything. Reads NMEA from the receiver and uses its fix and accuracy in place of the phone's GPS.
5. **Bluetooth laser distance meter** (native Android first): length goes straight into Sketch / Field plan boxes.
