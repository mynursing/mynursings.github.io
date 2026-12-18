#!/usr/bin/env bash
# My Nursing - manage coupon codes. In Google Cloud Shell:
#   rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn
#   bash ~/mn/firebase/coupon.sh add HARD100 100 5      (100% off, 5 uses, any plan)
#   bash ~/mn/firebase/coupon.sh list
#   bash ~/mn/firebase/coupon.sh off HARD100
# The payment functions must be deployed once with coupon support (firebase/add-notes.sh does it).
set -euo pipefail
cd "$(dirname "$0")"
gcloud config set project mynursing >/dev/null 2>&1 || true
node functions/coupon.js mynursing "$@"
