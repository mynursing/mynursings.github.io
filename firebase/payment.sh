#!/usr/bin/env bash
# My Nursing - check one Razorpay payment and unlock its plan by hand if it didn't unlock.
# In Google Cloud Shell:
#   rm -rf ~/mn && git clone --depth 1 https://github.com/mynursing/mynursings.github.io ~/mn
#   bash ~/mn/firebase/payment.sh check pay_XXXXXXXX
#   bash ~/mn/firebase/payment.sh unlock pay_XXXXXXXX
set -euo pipefail
cd "$(dirname "$0")"
gcloud config set project mynursing >/dev/null 2>&1 || true
node functions/payment.js mynursing "$@"
