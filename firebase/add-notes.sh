#!/usr/bin/env bash
# My Nursing - add NEW paid notes from an add-on pack, without the big private zip.
#
# An add-on pack is a small zip with the same layout as the private paid export:
#   questions-FULL.js   (only the new topics)
#   banks/<topic>.json  (all questions of each new topic)
#   full/<file>.pdf     (the complete PDF of each new topic)
# Keep add-on packs private, together with "My Nursing paid content PRIVATE.zip".
# Never upload them to GitHub.
#
# In Google Cloud Shell: upload the pack (three-dot menu > Upload), then run
#   rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn && bash ~/mn/firebase/add-notes.sh
#
# It uploads the new full PDFs and question banks, then redeploys the payment
# functions so any new subject pass can be bought. Safe to run again.
set -euo pipefail

PROJECT=mynursing
BUCKET=mynursing.firebasestorage.app
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32mOK: %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }

ZIP="${1:-$(ls -t "$HOME"/*ADDON*.zip 2>/dev/null | head -1 || true)}"
if [ -z "$ZIP" ] || [ ! -f "$ZIP" ]; then
  warn "I can't find the add-on pack. Upload the file whose name contains ADDON"
  warn "(three-dot menu > Upload), then run this script again."
  exit 1
fi
DIR="$HOME/addon-export"
rm -rf "$DIR"
mkdir -p "$DIR"
unzip -oq "$ZIP" -d "$DIR"
if [ ! -f "$DIR/questions-FULL.js" ]; then
  warn "This zip is not an add-on pack (questions-FULL.js is missing)."
  exit 1
fi
gcloud config set project "$PROJECT" >/dev/null 2>&1 || true

say "1/2  Uploading the new paid notes and questions from $(basename "$ZIP")"
node functions/upload_paid.js "$DIR" "$PROJECT" "$BUCKET"

say "2/2  Updating the payment functions, prices and access rules"
command -v firebase >/dev/null || npm install -g firebase-tools@latest --no-audit --no-fund --loglevel=error >/dev/null
if ! firebase projects:list >/dev/null 2>&1; then
  warn "Open the link below, sign in with the SAME Google account as your Firebase project,"
  warn "allow access, then copy the code and paste it here."
  firebase login --no-localhost
fi
(cd functions && npm install --no-audit --no-fund --loglevel=error)
firebase deploy --only functions,storage,firestore:rules --force --project "$PROJECT"
ok "Done. The new notes are unlocked for students with a valid plan."
