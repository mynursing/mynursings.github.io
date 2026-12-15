#!/usr/bin/env bash
# My Nursing - save the Razorpay keys and (re)deploy the payment functions.
# Run in Google Cloud Shell:
#
#   bash ~/mn/firebase/set-keys.sh
#
# It asks for the Key Id and the Key Secret one at a time, checks them with Razorpay
# before saving, then redeploys the payment functions. Use it again to switch from
# test keys (rzp_test_...) to live keys (rzp_live_...).
set -euo pipefail

PROJECT=mynursing
REGION=asia-south1
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32mOK: %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }
bad()  { printf '\033[1;31m%s\033[0m\n' "$*"; }
has_secret() { gcloud secrets describe "$1" --project "$PROJECT" >/dev/null 2>&1; }

# Save a value as the newest version of a secret (no extra spaces or line breaks).
save_secret() {
  local name="$1" value="$2" tmp
  tmp="$(mktemp)"; printf '%s' "$value" > "$tmp"
  if has_secret "$name"; then
    gcloud secrets versions add "$name" --data-file="$tmp" --project "$PROJECT" >/dev/null
  else
    gcloud secrets create "$name" --data-file="$tmp" --replication-policy=automatic --project "$PROJECT" >/dev/null
  fi
  rm -f "$tmp"
}

# Remove old versions so only the newest one is kept.
prune_secret() {
  local name="$1" latest v
  latest="$(gcloud secrets versions describe latest --secret="$name" --project "$PROJECT" --format='value(name.basename())')"
  for v in $(gcloud secrets versions list "$name" --project "$PROJECT" --filter='state:enabled' \
             --format='value(name.basename())'); do
    [ "$v" = "$latest" ] || gcloud secrets versions destroy "$v" --secret="$name" --project "$PROJECT" --quiet >/dev/null 2>&1 || true
  done
}

gcloud config set project "$PROJECT" >/dev/null 2>&1 || true
command -v firebase >/dev/null || npm install -g firebase-tools@latest --no-audit --no-fund --loglevel=error >/dev/null

say "Razorpay keys"
warn "Have the Razorpay pop-up or your saved note open. Paste ONE key at a time."

while true; do
  echo
  read -r -p "1) Paste the Key Id (it starts with rzp_test_ or rzp_live_) and press Enter: " KID
  KID="${KID//[[:space:]]/}"
  if [[ ! "$KID" =~ ^rzp_(test|live)_[A-Za-z0-9]{8,30}$ ]]; then
    bad "That is not a Key Id. The Key Id starts with rzp_test_ (or rzp_live_). Try again."
    continue
  fi
  read -r -s -p "2) Paste the Key Secret (the OTHER key; it stays hidden) and press Enter: " KSEC; echo
  KSEC="${KSEC//[[:space:]]/}"
  if [[ "$KSEC" == rzp_* ]]; then
    bad "That was the Key Id again. The Secret is the other key, without rzp_. Start again."
    continue
  fi
  if [[ ! "$KSEC" =~ ^[A-Za-z0-9]{16,40}$ ]]; then
    bad "That does not look like a Key Secret (it should be about 24 letters and numbers). Start again."
    continue
  fi
  CODE="$(printf 'user = "%s:%s"\n' "$KID" "$KSEC" | curl -s -o /dev/null -w '%{http_code}' -K - \
          'https://api.razorpay.com/v1/orders?count=1' || true)"
  if [ "$CODE" = "200" ]; then
    ok "Razorpay accepted these keys"
    break
  elif [ "$CODE" = "401" ]; then
    bad "Razorpay says these two keys do not belong together. Copy both from the SAME"
    bad "pop-up (or Regenerate Key in Razorpay and copy both again), then start again."
  else
    warn "Could not reach Razorpay to check the keys (code $CODE). Saving them anyway."
    break
  fi
done

say "Saving the keys"
save_secret RAZORPAY_KEY_ID "$KID"
save_secret RAZORPAY_KEY_SECRET "$KSEC"
ok "keys saved (${KID:0:9}... and a ${#KSEC}-character secret)"

NEW_WEBHOOK=0
if ! has_secret RAZORPAY_WEBHOOK_SECRET || [[ "$KID" == rzp_live_* ]]; then
  # A fresh webhook secret the first time, and again when switching to live keys.
  save_secret RAZORPAY_WEBHOOK_SECRET "$(openssl rand -hex 24)"
  NEW_WEBHOOK=1
fi

say "Deploying the payment functions"
(cd functions && npm install --no-audit --no-fund --loglevel=error)
firebase deploy --only functions --force --project "$PROJECT"
ok "payment functions are live with the new keys"

prune_secret RAZORPAY_KEY_ID
prune_secret RAZORPAY_KEY_SECRET
prune_secret RAZORPAY_WEBHOOK_SECRET

if [ "$NEW_WEBHOOK" = "1" ]; then
  MODE="Test"; [[ "$KID" == rzp_live_* ]] && MODE="Live"
  WH="$(gcloud secrets versions access latest --secret=RAZORPAY_WEBHOOK_SECRET --project "$PROJECT")"
  say "Last step in the Razorpay dashboard ($MODE Mode)"
  cat <<EOF
Razorpay > Account & Settings > Webhooks: edit the webhook (or Add New Webhook):

  Webhook URL:     https://$REGION-$PROJECT.cloudfunctions.net/razorpayWebhook
  Secret:          $WH
  Active events:   order.paid   (tick only this one)

Copy the secret from here into Razorpay. Do not send it to anyone or put it in a screenshot.
EOF
else
  ok "Webhook secret unchanged - nothing to do in Razorpay. Try the test payment again."
fi
