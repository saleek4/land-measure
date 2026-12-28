# Measure All: Google Play listing (English only)

Package id (proposal): `com.simplesolve.measureall`. Category: Tools (or Maps & Navigation). Free to install, contains in-app purchases (Pro) and ads (free version).

## App name (max 30)
Measure All: Land Area & Tools

## Short description (max 80)
Measure land area with phone GPS, satellite map or tape lengths. Cent and acre.

## Full description (max 4000)
Measure All helps you measure the area of a plot of land using only your phone. It works for a small house plot of 1 cent up to a farm of 10 acres.

Choose the way that fits your land:
• Stand on each corner: the app takes a GPS reading at every corner and averages it for a steadier result.
• Walk the boundary: walk around the land and the app builds the outline.
• Satellite map: tap the corners on a satellite picture, pinch to zoom, drag a point to fix it.
• Tape lengths and sketch: draw the shape, type the lengths you measured with a tape, and the app works out the shape and area. It tells you which lengths do not fit.
• Photo of a paper plan: use a photo of a plan as a background and trace over it.

Fix and check your measurement:
• Edit sides and points, set a length or an angle, undo and redo.
• Fit the plot to an area you want, move or turn it, split it in two, or exclude a house, pond or road.
• Compare with the area written in your land record and see the difference in percent.
• Correct a weak GPS corner using two tape lengths, or measure a corner again and average.
• Add notes and photos to points.

Units for India and beyond: cent, acre, guntha, ground, square metre, square feet, square yard, hectare, kanal, marla, and a built-in unit converter.

Save and share:
• Save plots on your phone, search them, edit them later.
• Export a PDF, a picture, KML or GeoJSON. Import KML or GeoJSON from other apps.
• Back up all plots to a file.

Honest about accuracy: phone GPS is usually 2 to 5 metres off in the open, and worse under trees or near buildings. Measure All shows an error estimate with every result. For small plots use a tape. This app is a measuring aid, not a legal survey, and it cannot replace a licensed surveyor or your land records.

Your privacy: no account needed. Plots and photos stay on your phone.

## Add to the full description when Pro and ads are switched on (not in Play yet)
Free and Pro: the free version includes one land measurement and shows ads. Pro (1 day, 1 month or 1 year) gives unlimited land measurements and no ads. The other tools and the unit converter are free.

## Data safety form (answers to give)
Everything below must stay true. If a feature changes, update the form.

**Does the app collect or share data?** Yes, because of the ad software (Google AdMob). The cloud account is OFF, so no e-mail and no plots are collected. Compare with Google's own AdMob data disclosure page when filling the form.

| Data type | Collected | Shared | Why | Optional | Notes |
|---|---|---|---|---|---|
| Approximate location (from the IP address) | Yes (AdMob) | Yes | Advertising, analytics, fraud prevention | No | |
| App interactions (launches, taps, ad views) | Yes (AdMob) | Yes | Advertising, analytics, fraud prevention | No | |
| Diagnostics (crash, performance) | Yes (AdMob) | Yes | Advertising, analytics, fraud prevention | No | |
| Device or other IDs (advertising ID) | Yes (AdMob) | Yes | Advertising, analytics, fraud prevention | No | |
| Crash logs | Yes (AdMob) | Yes | Advertising, analytics, fraud prevention | No | |
| In-app search history (place name typed on the map) | Yes (OpenStreetMap) | No | App functionality | Yes | |
| Precise location (GPS) | Processed on the phone; map tiles of the area on screen are requested from Esri | No | App functionality | Yes | Answered in the form: collected, not shared, optional. |

Not collected: contacts, files, photos, e-mail, health, financial info, browsing history.
Daily steps (v45, Android, opt-in): "Physical activity" permission (ACTIVITY_RECOGNITION) + step sensor; steps per day stay in the app on the phone and are never sent, so under Google's rules this should count as processed on the device, not "collected" (re-check the current wording of "Health and fitness > Fitness info" when filling the form). The internet speed test sends test data to Cloudflare (speed.cloudflare.com), which sees the IP address; results stay on the phone.
Security: data is encrypted in transit (HTTPS). No account, so nothing of the user is held by us.
Notes to remember: map pictures come from Esri and place search from OpenStreetMap Nominatim, so those services see the map area or search words the user looks at, plus the usual network address. Re-check Google's wording on "service providers" when filling the form.

## Other Play Console items
- Privacy policy URL: https://saleek4.github.io/land-measure/privacy.html (put the contact e-mail in first).
- Account creation: the app does not let users make an account (cloud is off).
- Content rating: no violence, no user chat, no gambling. Expect "Everyone".
- Target audience: 18 and over is the safe choice (not a children's app).
- Ads: YES, the app contains ads. Advertising ID: used (advertising). Contains in-app purchases: yes (Pro: day, month, year). News app: no. Government app: no.
- Location permission declaration: foreground location only, used when the user taps GPS to place a corner.
- Reviewer access: all functions are available without sign-in.
- Screenshots: phone screenshots (at least 2, take 6) of Home, GPS capture, satellite map with a plot, Sketch, Result, Plots list. Made by `node tests/store_shots.js` into `store/phone/`.
- Graphics: icon `store/icon-512.png`, feature graphic `store/feature-graphic-1024x500.png`.

## Before publishing (from CLAUDE.md)
Check Esri's terms for tiles in a published app, switch from the public Nominatim server to a proper geocoder, and check the name "Measure All" for trademark and Play Console conflicts.
Terms: https://saleek4.github.io/land-measure/terms.html
