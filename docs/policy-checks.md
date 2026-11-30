# Policy and law checks (Part D) — read 2026-11-30

Not legal advice. "UNVERIFIED" = I could not open or confirm the official page.

## Google Play
- Subscriptions policy (https://support.google.com/googleplay/android-developer/answer/9900533, read via search result 2026-11-30, page date UNVERIFIED):
  - A subscription must give sustained or recurring value for its whole life.
  - Products with no sustained value must be an in-app product (one-time / consumable), not a subscription.
  - You may not disguise one-time benefits as a subscription.
- Understanding subscriptions (https://support.google.com/googleplay/android-developer/answer/12154973): a subscription = benefits users can access during a stated time period; a base plan can be auto-renewing or prepaid.
- Create subscription steps (https://support.google.com/googleplay/android-developer/answer/140504): prepaid durations include one day, three days, one week, four weeks, one month ... one year. Benefit text must not mention free trial or price (not all users are eligible).
- Billing docs (https://developer.android.com/google/play/billing/subs): prepaid plans do not renew; user must top up. Each purchase must be acknowledged; prepaid plans shorter than a week must be acknowledged within half the plan length (a 1-day plan: 12 hours).
- Payments policy page (https://support.google.com/googleplay/android-developer/answer/9858738): I could NOT open it (the fetch needed approval). So the exact paywall-disclosure list (price, period, renewal, cancel, trial terms) is **UNVERIFIED**. Safe practice meanwhile: show price, period, "does not renew" (for prepaid), how to cancel / that nothing renews, trial terms, before the buy button.
- Play refund policy: **UNVERIFIED** (not opened).
- 1-day prepaid pass: allowed as a base plan duration (above). Whether review accepts it as "sustained value": **UNVERIFIED**. Pro features stay available through the whole 24 hours, so it matches "benefits during a stated time period", but it is a judgement call.
- Merchant (IAP) accounts must show their full address on Google Play (https://support.google.com/googleplay/android-developer/answer/13634081). Home address would become public: use a business address in the payments profile.
- India: merchant verification is needed to sell (https://support.google.com/paymentscenter/answer/7421525). GST: India-based developers work out and pay their own GST.

## India law
- Consumer Protection Act 2019 s.2(46) "unfair contract": terms that cause a significant change in the consumer's rights; consumer commissions can treat such terms as unfair. A liability limit cannot override this. s.34(2)(d): consumer can file where they live or do business. So the Malappuram court clause must keep the consumer carve-out.
- Consumer Protection (E-Commerce) Rules 2020: apply to digital products; need a grievance officer (acknowledge in 48 h, resolve in 1 month) and display legal name and address. Whether a one-person app seller is covered: **UNVERIFIED** (lawyer).
- DPDP Rules 2025: notified 13/14 Nov 2025. Core duties (notice, consent, security, rights) apply from 13 May 2027; consent managers from 13 Nov 2026. If the app collects nothing off the phone, few duties; if ads or cloud account are added, notice + consent + contact details are needed. **Lawyer to confirm** whether on-phone-only location counts.

## What changes the texts
- No ads at launch, cloud off: privacy page says nothing leaves the phone except map tile requests and place-search text.
- If ads/cloud are added later: update privacy.html, terms, Data safety, DPDP consent.
