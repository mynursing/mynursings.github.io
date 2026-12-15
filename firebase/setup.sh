#!/usr/bin/env bash
# My Nursing - paid plans setup. Run in Google Cloud Shell (works from a tablet):
#
#   git clone -b paid-version https://github.com/mynursing/mynursings.github.io mn && bash mn/firebase/setup.sh
#
# Before running, upload "My Nursing paid content PRIVATE.zip" to Cloud Shell
# (three-dot menu > Upload). Safe to run again: it updates what is already there.
# Run it again later to switch Razorpay from test keys to live keys.
set -euo pipefail

PROJECT=mynursing
BUCKET=mynursing.firebasestorage.app
REGION=asia-south1
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32mOK: %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }
ask()  { local a; read -r -p "$1 (y/n) " a; [[ "$a" =~ ^[Yy] ]]; }
has_secret() { gcloud secrets describe "$1" --project "$PROJECT" >/dev/null 2>&1; }

gcloud config set project "$PROJECT" >/dev/null 2>&1 || true

say "1/6  Getting the Firebase tools"
npm install -g firebase-tools@latest --no-audit --no-fund --loglevel=error >/dev/null
ok "firebase-tools $(firebase --version)"

say "2/6  Firebase sign-in"
if ! firebase projects:list >/dev/null 2>&1; then
  warn "Open the link below, sign in with the SAME Google account as your Firebase project,"
  warn "allow access, then copy the code and paste it here."
  firebase login --no-localhost
fi
firebase use "$PROJECT" >/dev/null
ok "using project $PROJECT"

say "3/6  Database and file security rules"
warn "If it asks to grant a role so Storage rules can read Firestore, answer Y."
firebase deploy --only firestore:rules,storage --project "$PROJECT"
ok "rules are live"

say "4/6  Letting mynursings.in open the PDFs (CORS)"
gcloud storage buckets update "gs://$BUCKET" --cors-file=cors.json
ok "CORS set on $BUCKET"

say "5/6  Uploading the paid content (full PDFs + all questions)"
if [ ! -d "$HOME/paid-export/banks" ]; then
  ZIP="$(ls "$HOME"/*PRIVATE*.zip 2>/dev/null | head -1 || true)"
  if [ -z "$ZIP" ]; then
    warn "I can't find the private zip. In Cloud Shell use the three-dot menu > Upload,"
    warn "choose 'My Nursing paid content PRIVATE.zip', then run this script again."
    exit 1
  fi
  mkdir -p "$HOME/paid-export"
  unzip -oq "$ZIP" -d "$HOME/paid-export"
fi
node functions/upload_paid.js "$HOME/paid-export" "$PROJECT" "$BUCKET"

say "6/6  Payment functions (Razorpay)"
if ! ask "Do you have your Razorpay Key Id and Key Secret ready?"; then
  warn "Stopped before payments. Everything else is done."
  warn "When you have the Razorpay keys, run:  bash ~/mn/firebase/setup.sh"
  exit 0
fi

for S in RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET; do
  if has_secret "$S" && ! ask "$S is already saved. Replace it (for example test -> live keys)?"; then
    continue
  fi
  warn "Paste your $S below and press Enter (the text stays hidden)."
  firebase functions:secrets:set "$S" --project "$PROJECT"
done

if ! has_secret RAZORPAY_WEBHOOK_SECRET; then
  TMP="$(mktemp)"; openssl rand -hex 24 | tr -d '\n' > "$TMP"
  firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET --data-file="$TMP" --project "$PROJECT" >/dev/null
  rm -f "$TMP"
fi

(cd functions && npm install --no-audit --no-fund --loglevel=error)

deploy_functions() { firebase deploy --only functions --force --project "$PROJECT"; }
if ! deploy_functions; then
  warn "Deploy failed. Giving the build account the permission new projects often lack, then retrying..."
  NUM="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
  gcloud projects add-iam-policy-binding "$PROJECT" \
    --member="serviceAccount:${NUM}-compute@developer.gserviceaccount.com" \
    --role="roles/cloudbuild.builds.builder" --condition=None >/dev/null
  sleep 60
  deploy_functions
fi
ok "payment functions are live"

WH="$(gcloud secrets versions access latest --secret=RAZORPAY_WEBHOOK_SECRET --project "$PROJECT")"
say "ALL DONE. Last step in the Razorpay dashboard"
cat <<EOF
Razorpay > Account & Settings > Webhooks > Add new webhook:

  Webhook URL:     https://$REGION-$PROJECT.cloudfunctions.net/razorpayWebhook
  Secret:          $WH
  Active events:   order.paid   (tick only this one)

Copy the URL and secret from here into Razorpay (do not send the secret to anyone).
EOF
