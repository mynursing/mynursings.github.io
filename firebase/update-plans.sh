#!/usr/bin/env bash
# My Nursing - update the payment functions and access rules after a change to plans or prices
# (for example the monthly plans and the 2-day trial). Uploads no notes or questions.
#
# In Google Cloud Shell run
#   rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn && bash ~/mn/firebase/update-plans.sh
# Safe to run again.
set -euo pipefail

PROJECT=mynursing
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32mOK: %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }

gcloud config set project "$PROJECT" >/dev/null 2>&1 || true
say "Updating the payment functions, prices and access rules"
command -v firebase >/dev/null || npm install -g firebase-tools@latest --no-audit --no-fund --loglevel=error >/dev/null
if ! firebase projects:list >/dev/null 2>&1; then
  warn "Open the link below, sign in with the SAME Google account as your Firebase project,"
  warn "allow access, then copy the code and paste it here."
  firebase login --no-localhost
fi
(cd functions && npm install --no-audit --no-fund --loglevel=error)
firebase deploy --only functions,storage,firestore:rules --force --project "$PROJECT"
ok "Done. The monthly plans and the 2-day trial can now be bought."
warn "Monthly renewals unlock through the Razorpay webhook: make sure it sends the subscription.charged,"
warn "subscription.cancelled, subscription.halted and subscription.completed events as well as order.paid."
