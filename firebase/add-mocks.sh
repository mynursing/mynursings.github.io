#!/usr/bin/env bash
# My Nursing - upload full mock papers (for example the NORCET 12 expected papers)
# from a private MOCK pack, without touching notes, prices or the payment functions.
#
# A MOCK pack is a small zip with the same layout as an add-on pack, but questions only:
#   questions-FULL.js   (one line: window.TOPICS=[{"id":"n12-1","f":"n12-1.pdf"}, ...];)
#   banks/<paper>.json  ({"s":"all","qs":[[subject, question, [4 options], answer index, explanation], ...]})
# s = "all" means only students with an all-access plan can read the paper (see firestore.rules).
# Keep MOCK packs private. Never upload them to GitHub.
#
# In Google Cloud Shell: upload the pack (three-dot menu > Upload), then run
#   rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn && bash ~/mn/firebase/add-mocks.sh
# Safe to run again; it overwrites the same papers.
set -euo pipefail

PROJECT=mynursing
BUCKET=mynursing.firebasestorage.app
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"

ZIP="${1:-$(ls -t "$HOME"/*MOCK*.zip 2>/dev/null | head -1 || true)}"
if [ -z "$ZIP" ] || [ ! -f "$ZIP" ]; then
  printf '\033[1;33m%s\033[0m\n' "I can't find the mock pack. Upload the file whose name contains MOCK (three-dot menu > Upload), then run this again."
  exit 1
fi
DIR="$HOME/mock-export"
rm -rf "$DIR"
mkdir -p "$DIR"
unzip -oq "$ZIP" -d "$DIR"
if [ ! -f "$DIR/questions-FULL.js" ]; then
  printf '\033[1;33m%s\033[0m\n' "This zip is not a mock pack (questions-FULL.js is missing)."
  exit 1
fi
gcloud config set project "$PROJECT" >/dev/null 2>&1 || true
printf '\n\033[1;36m== Uploading the mock papers from %s\033[0m\n' "$(basename "$ZIP")"
node functions/upload_paid.js "$DIR" "$PROJECT" "$BUCKET"
printf '\033[1;32m%s\033[0m\n' "OK: the papers are live for students with an all-access plan."
