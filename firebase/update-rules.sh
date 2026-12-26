#!/usr/bin/env bash
# My Nursing - update only the database access rules (for example after the student profile was added).
# Changes no payments, prices, notes or questions.
#
# In Google Cloud Shell run
#   rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn && bash ~/mn/firebase/update-rules.sh
# Safe to run again.
set -euo pipefail

PROJECT=mynursing
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32mOK: %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }

gcloud config set project "$PROJECT" >/dev/null 2>&1 || true
say "Updating the database access rules"
command -v firebase >/dev/null || npm install -g firebase-tools@latest --no-audit --no-fund --loglevel=error >/dev/null
if ! firebase projects:list >/dev/null 2>&1; then
  warn "Open the link below, sign in with the SAME Google account as your Firebase project,"
  warn "allow access, then copy the code and paste it here."
  firebase login --no-localhost
fi
firebase deploy --only firestore:rules --project "$PROJECT"
ok "Done. Students can now save their profile and see their progress on every device."
