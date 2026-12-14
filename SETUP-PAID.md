# Paid plans for mynursings.in - setup guide

This branch (`paid-version`) adds login, plans and locked content. The live site is not
affected until this branch is merged into `main`.

## What is free and what is paid

| Free for everyone | Needs a plan |
|---|---|
| 20-question tests (topic quick tests and the mixed Mini test) | 50, 100 and 200-question tests, full topic tests |
| 20 free practice questions per topic | Every question in the subject |
| First 5 pages of every PDF (`preview/` folder) | Complete PDF notes |
| Web notes, study plan, notes pages | |

Plans: **Subject pass ₹99/year** or **All-access ₹799/year** (one-time payment, no auto-renewal).
Change prices in **two** places: `paid-config.js` (shown on the site) and
`firebase/functions/index.js` (amount actually charged).

## Files in this branch

- `paid-config.js` - your Firebase web keys, prices, contact email. Empty keys = DEMO MODE.
- `paid.js` - login (mobile OTP + email), plans page, account page, paywall, Razorpay checkout.
- `index.html` - locks, free previews, Plans and My account pages, footer links.
- `questions.js` - now holds only the free questions (620 of 1,970).
- `preview/` - first 5 pages of each PDF. The full PDFs are no longer in the public files.
- `terms.html`, `privacy.html`, `refund.html`, `contact.html` - drafts: fill every `[BRACKET]`.
- `firebase/` - payment functions, database and storage security rules, upload script.
- `tools/split_content.py` - re-creates the free/paid split when you add new notes or questions.

The **paid content** (full PDFs + full question bank) is in the private zip
"My Nursing paid content PRIVATE.zip". Never upload it to GitHub.

## Step 1 - Firebase (login, database, file storage, payment functions)

1. Go to console.firebase.google.com → **Add project** (e.g. `mynursing`).
2. Upgrade the project to the **Blaze (pay-as-you-go)** plan. Mobile OTP login and the
   payment functions need it. Set a **budget alert** (e.g. ₹500) in Google Cloud billing.
3. **Authentication → Sign-in method:** enable **Phone** and **Email/Password**.
   **Settings → Authorized domains:** add `mynursings.in` and `www.mynursings.in`.
4. **Firestore Database → Create** (production mode, location `asia-south1` Mumbai).
5. **Storage → Get started** (location `asia-south1`).
6. **Project settings → Your apps → Web app (</>)** → register → copy `apiKey`, `authDomain`,
   `projectId`, `storageBucket`, `appId` into `paid-config.js`. Also fill `CONTACT_EMAIL`.

## Step 2 - Razorpay

1. Sign up at razorpay.com. You can start in **Test mode** straight away.
2. **Account & Settings → API Keys** → generate **Test** keys (`rzp_test_...` + secret).
3. Complete **KYC** and add your website for **Live** keys (needed before real payments).
   Razorpay checks the Terms, Privacy, Refund and Contact pages, so fill them first.

## Step 3 - Deploy the functions and rules (on a computer, once)

Needs Node.js 20 and the Firebase CLI (`npm install -g firebase-tools`).

```
firebase login
cd firebase
# put your project id in .firebaserc
cd functions && npm install && cd ..
firebase functions:secrets:set RAZORPAY_KEY_ID          # paste rzp_test_... key id
firebase functions:secrets:set RAZORPAY_KEY_SECRET      # paste the key secret
firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET  # any long random text, also used in step 4
firebase deploy --only functions,firestore:rules,storage
gcloud storage buckets update gs://YOUR-BUCKET --cors-file=cors.json
```

## Step 4 - Razorpay webhook

Razorpay → **Webhooks → Add**: URL = the `razorpayWebhook` address printed by the deploy
(like `https://asia-south1-PROJECT.cloudfunctions.net/razorpayWebhook`), event **order.paid**,
secret = the same text as `RAZORPAY_WEBHOOK_SECRET`. This unlocks plans even if a student closes
the page right after paying.

## Step 5 - Upload the paid content

Firebase **Project settings → Service accounts → Generate new private key** (keep this file
private, never put it on GitHub). Then:

```
cd firebase/functions
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/the-key.json
node upload_paid.js /path/to/paid-export YOUR-BUCKET
```

## Step 6 - Test, then launch

1. Open the site from this branch locally, log in, buy a plan with Razorpay **test** payment
   details, check that notes and big tests unlock.
2. Switch the two Razorpay secrets to your **Live** keys (`firebase functions:secrets:set ...`)
   and redeploy functions.
3. Merge `paid-version` into `main` - the site goes live with plans.

## Important before launch

- **Old files in GitHub history:** the full PDFs and full question bank were public before,
  so they are still in this repository's history. To stop downloads from history, the history
  must be cleaned (or the site moved to a new repository) after launch.
- **Android app:** Google Play has its own rules for selling digital content inside apps. Check
  the current Play billing rules for India before payments are enabled in the app.
- **Adding new notes later:** add the full PDF and its questions to your private
  `questions-FULL.js`, run `python3 tools/split_content.py questions-FULL.js /path/to/paid-export`,
  then run `upload_paid.js` again.
