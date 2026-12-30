# Paid plans for mynursings.in - setup guide

This adds login, plans and locked content. It went live on `main` on 15 December 2026.

## What is free and what is paid

| Free for everyone | Needs a plan |
|---|---|
| 20-question tests (topic quick tests and the mixed Mini test) | 50, 100 and 200-question tests, full topic tests |
| 20 free practice questions per topic | Every question in the subject |
| First 5 pages of every PDF (`preview/` folder) | Complete PDF notes |
| Web notes, study plan, notes pages | |

**Free sample sets:** practice sets listed in `FREE_SETS` in `paid-config.js` (now NORCET 12 Prelims Set 1, `n12-1`) open free for any logged-in student. The same ids must be listed in the `banks` rule in `firebase/firestore.rules`; after changing that rule run `bash ~/mn/firebase/update-rules.sh` in Cloud Shell.

**Free subjects:** subjects listed in `FREE_SUBJECTS` in `paid-config.js` (now Communicative English `eng`, Applied Anatomy `aan`, Applied Physiology `aph`, Applied Sociology `aso`, Applied Psychology `aps`, Nursing Foundation I `nfo`, Applied Biochemistry `abi`, Applied Nutrition and Dietetics `anu`, Nursing Foundation II `nfb`, Health/Nursing Informatics `hni`, Applied Microbiology and Infection Control `amc`, Pharmacology I `pha`, Pathology I `pat` and Adult Health Nursing I `ahn`, Pharmacology II `phb`, Pathology II and Genetics `pgn`, Adult Health Nursing II `ahb`, Professionalism, Values and Ethics `pve`, Child Health Nursing I `chi`, Mental Health Nursing I `mha`, Community Health Nursing I `cha`, Nursing Education `edu`, Forensic Nursing and Indian Laws `frn`, Child Health Nursing II `chj`, Mental Health Nursing II `mhb`, Nursing Management and Leadership `nml`, OBG Nursing I `oba`, Community Health Nursing II `chb`, Nursing Research and Statistics `nrs`, OBG Nursing II `obb`) are open to everyone with no login. Their complete PDFs sit in the public `preview/` folder, they are not in the Firebase `SUBJECTS` list, nothing is uploaded to Firebase for them, and they are left out of the plan choices. A free subject with no MCQs hides its practice and test buttons.

Plans: **Subject notes pass ₹99/year** (complete PDF notes of one subject), **Subject MCQ pass ₹199/year** (all MCQs and tests of one subject) or **All-access ₹1,499/year** (all notes, every MCQ and all tests). One-time payment, no auto-renewal. Subject passes bought before December 2026 also include that subject's MCQs until they expire.

Monthly plans renew automatically through Razorpay Subscriptions until the student cancels in My account: **All-access ₹199/month**, **All subjects notes ₹99/month**, **All MCQs ₹149/month** (every MCQ, mock test and NORCET paper). The payment functions create the Razorpay plans themselves on first use (Firestore `rzpPlans`). Renewals unlock through the webhook, so the Razorpay webhook must send `subscription.charged`, `subscription.cancelled`, `subscription.halted` and `subscription.completed` as well as `order.paid`. Coupons work on yearly plans, and on a monthly plan only when the coupon names it (first month's discount, then full price). **2-day trial ₹2** is a monthly all-access subscription that takes ₹2 upfront and then ₹199/month automatically after 2 days unless cancelled. It unlocks everything and can be used once per account (users/<uid>.trial). Prices are in `paid-config.js` and `firebase/functions/index.js`; after changing them run `bash ~/mn/firebase/update-plans.sh` in Cloud Shell.
Change prices in **two** places: `paid-config.js` (shown on the site) and
`firebase/functions/index.js` (amount actually charged).

## Files in this branch

- `paid-config.js` - your Firebase web keys, prices, contact email. Empty keys = DEMO MODE.
- `paid.js` - login (mobile OTP + email), plans page, account page, paywall, Razorpay checkout.
- `index.html` - locks, free previews, Plans and My account pages, footer links.
- `questions.js` - now holds only the free questions (620 of 1,970).
- `preview/` - first 5 pages of each PDF. The full PDFs are no longer in the public files.
- `terms.html`, `privacy.html`, `refund.html`, `contact.html` - drafts: fill every `[BRACKET]`.
- `firebase/` - payment functions, database and storage security rules, upload script,
  and `setup.sh` (one-command setup in Google Cloud Shell).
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
   `projectId`, `storageBucket`, `appId` into `paid-config.js` (done for project `mynursing`).
   Also fill `CONTACT_EMAIL`.

## Step 2 - Razorpay

1. Sign up at razorpay.com. You can start in **Test mode** straight away.
2. **Account & Settings → API Keys** → generate **Test** keys (`rzp_test_...` + secret).
3. Complete **KYC** and add your website for **Live** keys (needed before real payments).
   Razorpay checks the Terms, Privacy, Refund and Contact pages, so fill them first.

## Step 3 - Run the setup script in Google Cloud Shell (works from a phone or tablet)

Done once, and again whenever you change rules, functions or paid content. No computer needed.

1. Open **https://shell.cloud.google.com** in Chrome, signed in with the same Google account as
   the Firebase project (if you use several accounts, add `?authuser=1` or the right number).
2. Three-dot menu → **Upload** → choose `My Nursing paid content PRIVATE.zip`.
3. Paste this one line and press Enter:

```
git clone --depth 1 https://github.com/mynursing/mynursings.github.io mn && bash mn/firebase/setup.sh
```

The script (`firebase/setup.sh`):
- installs the Firebase tools and signs you in,
- deploys the Firestore and Storage security rules,
- sets CORS on the bucket so mynursings.in can open the full PDFs,
- uploads all full PDFs and question banks (`functions/upload_paid.js`, uses your Cloud Shell
  login - no service-account key file needed),
- asks for the Razorpay **Key Id** and **Key Secret** (typed hidden, saved in Secret Manager),
  makes a random webhook secret, and deploys the payment functions (Node.js 24),
- prints the webhook URL and secret for Step 4.

If you don't have Razorpay keys yet, answer **n** at the last question; run the script again later.
If Cloud Shell was reset, `rm -rf ~/mn` before the clone line.

## Step 4 - Razorpay webhook

Razorpay → **Account & Settings → Webhooks → Add new webhook**: paste the URL and secret the
script printed, tick only the event **order.paid**. Add it in **Test mode** now and again in
**Live mode** when you switch. This unlocks plans even if a student closes the page right after
paying.

## Step 5 - Protect against SMS fraud

Firebase → **Authentication → Settings → SMS region policy** → **Allow** only **India**. Phone OTP
messages beyond the free daily amount are billed, and this stops bots sending OTPs abroad.

## Step 6 - Test, then launch

1. The site is live with plans (merged into `main` on 15 Dec 2026) while Razorpay is in
   **Test Mode**. Log in, buy a plan with Razorpay **test** payment details (UPI
   `success@razorpay`), check that notes and big tests unlock.
2. After Razorpay activates the account, generate **Live** keys and run
   `bash ~/mn/firebase/set-keys.sh` in Cloud Shell. It checks the keys with Razorpay, saves them,
   makes a new webhook secret and redeploys. Then add the webhook in Razorpay **Live** mode
   with the URL and secret it prints.

## Important before launch

- **Old files in GitHub history:** the full PDFs and full question bank were public before,
  so they are still in this repository's history. To stop downloads from history, the history
  must be cleaned (or the site moved to a new repository) after launch.
- **Android app:** Google Play has its own rules for selling digital content inside apps. Check
  the current Play billing rules for India before payments are enabled in the app.
- **Adding new notes later:** add the full PDF and its questions to your private
  `questions-FULL.js`, run `python3 tools/split_content.py questions-FULL.js /path/to/paid-export`,
  then run the setup script again (or `node upload_paid.js ~/paid-export mynursing mynursing.firebasestorage.app` in Cloud Shell).
- **Quick way to add new notes (add-on pack):** the public part (preview, free questions, topic
  entry) goes to GitHub, and the paid part comes as a small private zip with `ADDON` in its name.
  In Cloud Shell upload that zip and run:
  `rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn && bash ~/mn/firebase/add-notes.sh`
  It uploads only the new full PDFs and questions and redeploys the payment functions (needed when a
  new subject is added). Keep every add-on zip with your private paid content.
- **Subjects:** the subject list is in `index.html` (`const S`) and in `firebase/functions/index.js`
  (`SUBJECTS`). Keep the two in step. Anatomy & Physiology (`ana`) was added on 16 December 2026 and
  Microbiology (`mic`) on 19 December 2026,
  Oncology Nursing (`onc`, 19 chapters) on 21 December 2026, and
  Nutrition (`nut`, 8 chapters) on 22 December 2026.
  Psychology (`psy`, 8 chapters) on 22 December 2026.
  Sociology (`soc`, 6 chapters) on 22 December 2026.
  Biochemistry (`bio`, 6 chapters) on 22 December 2026.
  Critical Care & Emergency (`ccn`): chapter-wise notes ccn1-ccn57 (20 MCQs each, 5 free) added on 24 December 2026
  (pack: My Nursing ADDON critical care ch1-57.zip); ccn58-ccn123 on 24 December 2026 (pack: My Nursing ADDON critical care ch58-123.zip). Builder: critical-care/build/site_integrate_ccn.py in the project files.

## After adding new topics

1. Put the new topic(s) and their 20 free questions in `questions.js`, and the first 5 pages in `preview/`.
2. Add the chapter list of each new PDF to `chapters.js` (used by the reader's Chapters drawer) and, for a
   brand-new `/notes/<topic>/` page, its contents to `tools/new_topic_pages.json`.
3. Run `python3 tools/sync_site.py` - it creates the new `/notes/` pages, updates every count, the
   `/notes/` index, "More notes" cards and `sitemap.xml`.
4. Upload the paid part (full PDFs + question banks) with an add-on pack: `bash firebase/add-notes.sh`.

## Google tag (Google Ads + Google Analytics)

`tools/apply_chrome.py` puts the Google tag for Google Ads account `AW-677803768` and Google Analytics `G-VMDVCGZ56K`
straight after `<head>` on every page, including `index.html` (between `<!--mn:gtag-->` markers). To change an
account, edit `GTAG_ID` / `GA4_ID` there and run
`python3 tools/apply_chrome.py`. New `/notes/` pages copy it from their template.

## Coupon codes

Coupons are stored in Firestore `coupons/<CODE>` and checked by the payment functions, never in the website.
Manage them from Google Cloud Shell:

```
rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn
bash ~/mn/firebase/coupon.sh add HARD100 100 5      # 100% off, 5 uses in total, any plan
bash ~/mn/firebase/coupon.sh flat SAVE200 200 50     # Rs 200 off, 50 uses
bash ~/mn/firebase/coupon.sh flat NURSE200 200 50 all   # Rs 200 off yearly all-access only
bash ~/mn/firebase/coupon.sh flat FIRST50 50 50 mall   # Rs 50 off the first month of monthly all-access only
bash ~/mn/firebase/coupon.sh add NOTES50 50 20 subject   # only for subject notes passes
bash ~/mn/firebase/coupon.sh list
bash ~/mn/firebase/coupon.sh off HARD100
```

Each student can use a coupon once. A 100% coupon unlocks the plan straight away without Razorpay.

## Student profiles

Logged-in students have a **My profile** page (`/#profile`): name, age, gender, state and city, course and year,
college, up to 3 exam goals and an exam date, plus their plan and progress. Details are saved in Firestore
`profiles/<uid>`, and each device keeps a copy of its scores in `progress/<uid>/devices/<id>`. Only the student
can read or change their own (see `firebase/firestore.rules`). After changing the rules, run in Cloud Shell:

```
rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn && bash ~/mn/firebase/update-rules.sh
```

Until the rules are deployed, the profile is kept only in the student's browser and the page says so.
