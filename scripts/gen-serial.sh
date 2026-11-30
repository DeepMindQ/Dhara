#!/bin/bash
# Serial image generation with retry (rate-limit aware). Only generates missing files.
cd /home/z/my-project

STYLE="soft cream background, gentle natural window light, minimal organic premium aesthetic, professional product photography, no text, no words, high quality, detailed"

declare -A JOBS=(
  ["coconut-oil"]="Premium e-commerce product photography of an amber glass bottle of virgin coconut oil with a blank kraft paper label, fresh coconut halves with white flesh, shredded coconut flakes, $STYLE"
  ["sunflower-oil"]="Premium e-commerce product photography of an amber glass bottle of golden sunflower oil with a blank kraft paper label, one small sunflower head and a handful of sunflower seeds, $STYLE"
  ["sesame-oil"]="Premium e-commerce product photography of a dark amber glass bottle of sesame oil with a blank kraft paper label, small wooden bowls of white and black sesame seeds, $STYLE"
  ["nuvupappu"]="Premium e-commerce product photography of an amber glass bottle of golden specialty oil with a blank kraft paper label, roasted peanuts and sesame seeds in small wooden bowls, $STYLE"
  ["safflower-oil"]="Premium e-commerce product photography of an amber glass bottle of golden safflower oil with a blank kraft paper label, dried orange safflower petals, $STYLE"
  ["castor-oil"]="Premium e-commerce product photography of a pale amber glass bottle of castor oil with a blank kraft paper label, castor bean seed pods and dark green leaves, $STYLE"
  ["mustard-oil"]="Premium e-commerce product photography of a dark amber glass bottle of mustard oil with a blank kraft paper label, black mustard seeds in a small wooden spoon, $STYLE"
  ["buffalo-ghee"]="Premium e-commerce product photography of a glass jar of rich golden buffalo ghee with blank kraft paper lid band, small wooden bilona churner beside it, $STYLE"
  ["cow-ghee"]="Premium e-commerce product photography of a glass jar of pale golden cow ghee with blank kraft paper lid band, a wooden spoon with soft ghee, $STYLE"
  ["honey"]="Premium e-commerce product photography of a glass jar of golden multi-floral honey with blank kraft paper label, wooden honey dipper drizzling honey, piece of honeycomb, $STYLE"
  ["jaggery-powder"]="Premium e-commerce product photography of a glass jar filled with brown jaggery powder with blank kraft paper label, small pile of jaggery powder and a piece of sugarcane, $STYLE"
  ["coconut-powder"]="Premium e-commerce product photography of a glass jar of fine white desiccated coconut powder with blank kraft paper label, fresh coconut pieces, $STYLE"
)

ORDER=(coconut-oil sunflower-oil sesame-oil nuvupappu safflower-oil castor-oil mustard-oil buffalo-ghee cow-ghee honey jaggery-powder coconut-powder)

gen_one() { # file prompt size
  local out="$1" prompt="$2" size="$3"
  for attempt in 1 2 3; do
    z-ai image -p "$prompt" -o "$out" -s "$size" > "/tmp/sg-$(basename "$out" .png).log" 2>&1
    if [ -s "$out" ]; then echo "OK $out"; return 0; fi
    echo "retry $attempt failed for $out"; sleep 6
  done
  echo "FAIL $out"; return 1
}

START=${1:-0}
END=${2:-11}
for i in $(seq "$START" "$END"); do
  name="${ORDER[$i]}"
  out="./public/products/${name}.png"
  if [ -s "$out" ]; then echo "skip $name (exists)"; continue; fi
  gen_one "$out" "${JOBS[$name]}" 1024x1024
  sleep 2
done

echo "CHUNK DONE"
ls -la public/products/
