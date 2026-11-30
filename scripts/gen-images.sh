#!/bin/bash
# Dhara Naturals - product & brand image generation
cd /home/z/my-project

STYLE="soft cream background, gentle natural window light, minimal organic premium aesthetic, professional product photography, no text, no words, high quality, detailed"

gen() { # name prompt size
  z-ai image -p "$2" -o "./public/products/$1.png" -s "$3" > "/tmp/gen-$1.log" 2>&1
}

run_batch() { # parallel-safe wrapper: takes name|prompt args
  for item in "$@"; do
    name="${item%%|*}"; prompt="${item#*|}"
    z-ai image -p "$prompt" -o "./public/products/${name}.png" -s 1024x1024 > "/tmp/gen-${name}.log" 2>&1 &
  done
  wait
}

B1=(
"coconut-oil|Premium e-commerce product photography of an amber glass bottle of virgin coconut oil with a blank kraft paper label, fresh coconut halves with white flesh, shredded coconut flakes, $STYLE"
"sunflower-oil|Premium e-commerce product photography of an amber glass bottle of golden sunflower oil with a blank kraft paper label, one small sunflower head and a handful of sunflower seeds, $STYLE"
"sesame-oil|Premium e-commerce product photography of a dark amber glass bottle of sesame oil with a blank kraft paper label, small wooden bowls of white and black sesame seeds, $STYLE"
)
B2=(
"nuvupappu|Premium e-commerce product photography of an amber glass bottle of golden specialty oil with a blank kraft paper label, roasted peanuts and sesame seeds in small wooden bowls, $STYLE"
"safflower-oil|Premium e-commerce product photography of an amber glass bottle of golden safflower oil with a blank kraft paper label, dried orange safflower petals, $STYLE"
"castor-oil|Premium e-commerce product photography of a pale amber glass bottle of castor oil with a blank kraft paper label, castor bean seed pods and dark green leaves, $STYLE"
)
B3=(
"mustard-oil|Premium e-commerce product photography of a dark amber glass bottle of mustard oil with a blank kraft paper label, black mustard seeds in a small wooden spoon, $STYLE"
"buffalo-ghee|Premium e-commerce product photography of a glass jar of rich golden buffalo ghee with blank kraft paper lid band, small wooden bilona churner beside it, $STYLE"
"cow-ghee|Premium e-commerce product photography of a glass jar of pale golden cow ghee with blank kraft paper lid band, a wooden spoon with soft ghee, $STYLE"
)
B4=(
"honey|Premium e-commerce product photography of a glass jar of golden multi-floral honey with blank kraft paper label, wooden honey dipper drizzling honey, piece of honeycomb, $STYLE"
"jaggery-powder|Premium e-commerce product photography of a glass jar filled with brown jaggery powder with blank kraft paper label, small pile of jaggery powder and a piece of sugarcane, $STYLE"
"coconut-powder|Premium e-commerce product photography of a glass jar of fine white desiccated coconut powder with blank kraft paper label, fresh coconut pieces, $STYLE"
)

run_batch "${B1[@]}"; echo "batch1 done"
run_batch "${B2[@]}"; echo "batch2 done"
run_batch "${B3[@]}"; echo "batch3 done"
run_batch "${B4[@]}"; echo "batch4 done"

z-ai image -p "Wide hero banner for an organic food brand: rustic linen-draped table with amber glass bottles of golden cold-pressed oils, fresh green leaves, wooden bowls of seeds, soft morning sunlight and leaf shadows, cream and sage green tones, premium organic aesthetic, no text, high quality, detailed photography" -o "./public/brand/hero.png" -s 1440x720 > /tmp/gen-hero.log 2>&1 &
z-ai image -p "Warm documentary photograph of traditional Indian sun-drying of oil seeds: seeds and copra spread on woven jute mats under bright sun in a rural South Indian courtyard, terracotta and green tones, authentic artisanal atmosphere, no text, high quality" -o "./public/brand/story.png" -s 1344x768 > /tmp/gen-story.log 2>&1 &
wait

echo "ALL DONE"
ls -la public/products public/brand
