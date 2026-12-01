#!/bin/bash
# Vision QA for branded product labels: transcribe label text, flag watermarks.
cd /home/z/my-project
FILES=(
  sunflower-oil-sealed.png
  sunflower-oil-sealed.png
  mustard-oil-sealed.png
  mustard-oil-sealed.png
  safflower-oil-sealed.png
  castor-oil-sealed.png
  mustard-oil-sealed.png
  buffalo-ghee2-sealed.png
  cow-ghee2-sealed.png
  honey-sealed.png
  jaggery-powder-sealed.png
  coconut-powder-sealed.png
)
P='Look at the label printed on the product in this photo. Answer in exactly three lines: TEXT: <transcribe every word on the label, letter by letter, in quotes> / CORNER-CARD: <yes if any floating logo badge or watermark card exists in a corner, else no> / QUALITY: <one short sentence on whether the label reads as naturally printed ink on paper>.'
for f in "${FILES[@]}"; do
  echo "===== $f ====="
  z-ai vision -p "$P" -i "./public/products/$f" 2>/dev/null | python3 -c "
import json,sys
s=sys.stdin.read()
i=s.find('{')
try:
    d=json.loads(s[i:])
    print(d['choices'][0]['message']['content'].strip())
except Exception:
    print('PARSE FAIL')
"
done
