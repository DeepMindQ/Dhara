#!/bin/bash
# Retry-verify loop for stubborn labels: generate, vision-check, stop when correct.
cd /home/z/my-project
declare -A EXPECT
EXPECT[nuvupappu]="NUVUPAPPU OIL"
EXPECT[jaggery-powder]="JAGGERY POWDER"

for slug in "$@"; do
  exp="${EXPECT[$slug]}"
  for i in 1 2 3; do
    echo "--- $slug attempt $i ---"
    node scripts/label-images.mjs "$slug" 2>&1 | grep -E "^(OK|ERR|done)" 
    # figure out output file
    case "$slug" in
      nuvupappu) f="public/products/nuvupappu2-sealed.png" ;;
      jaggery-powder) f="public/products/jaggery-powder-sealed.png" ;;
    esac
    ans=$(z-ai vision -p "Look at the text printed on the product label in this photo. Transcribe the product name line and the bottom line exactly. Then answer on the last line strictly VERDICT: PASS if the product name is exactly '$exp' AND the bottom line ends with VIJAYAWADA (spelled V I J A Y A W A D A), otherwise VERDICT: FAIL." -i "./$f" 2>/dev/null | python3 -c "
import json,sys
s=sys.stdin.read(); i=s.find('{')
try:
    d=json.loads(s[i:]); print(d['choices'][0]['message']['content'].strip())
except Exception: print('PARSE FAIL')
")
    echo "$ans"
    if echo "$ans" | tail -1 | grep -q "VERDICT: PASS"; then
      echo ">>> $slug PASSED on attempt $i"
      break
    fi
  done
done
