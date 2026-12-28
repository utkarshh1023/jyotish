# shellcheck shell=bash
# Asks each provider whether it accepts the key. Keys travel through standard input, never on a command line.
id=$(get RAZORPAY_KEY_ID)
if [ -z "$id" ]; then warn "Razorpay is not set: customers cannot pay yet"
else
  code=$(printf 'user = "%s:%s"\n' "$id" "$(get RAZORPAY_KEY_SECRET)" | curl -s -m 20 -o /dev/null -w '%{http_code}' -K - "https://api.razorpay.com/v1/payments?count=1" || true)
  case "$code" in
    200) case "$id" in rzp_live_*) ok "Razorpay accepts the LIVE keys";; *) ok "Razorpay accepts the TEST keys: no real money moves";; esac;;
    401) bad "Razorpay refuses the keys: the id and the secret do not match";;
    *) warn "Razorpay could not be asked (answer ${code:-none})";;
  esac
fi
if [ -n "$(get RESEND_API_KEY)" ]; then ok "Email goes through Resend. Send a test from Admin > Notifications"
elif [ -z "$(get EMAIL_USERNAME)" ]; then warn "Email is not set: no booking confirmations yet"
else
  code=0; printf 'user = "%s:%s"\n' "$(get EMAIL_USERNAME)" "$(get EMAIL_APP_PASSWORD | tr -d ' ')" | curl -s -m 25 -o /dev/null --ssl-reqd -K - smtp://smtp.gmail.com:587 || code=$?
  case $code in
    0) ok "Gmail accepts the app password";;
    67) bad "Gmail refuses the password: it needs the 16-letter app password, not the normal one";;
    *) warn "Gmail could not be asked (curl $code). If this provider blocks mail, use Resend";;
  esac
fi
