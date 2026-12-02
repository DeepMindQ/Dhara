#!/bin/bash
# Dhara Naturals v2 — base product photos with BLANK WHITE labels
# (label artwork is composited programmatically afterwards)
cd /home/z/my-project
mkdir -p public/products-v2 scripts/pdf-extract

CAM="realistic professional food photography, 85mm lens, f/4, soft warm window light from the upper left, gentle realistic shadows, shallow depth of field, subtle film grain, natural imperfections, no text anywhere in the image, no words, no watermark"

LABEL="The bottle has a completely blank, plain pure-white matte paper label affixed flat on the front of its body, facing the camera straight-on, with no text, no logo, no design, no lines on it whatsoever"

gen() {
  z-ai image -p "$2" -o "public/products-v2/$1.png" -s 1024x1024 > "/tmp/gen2-$1.log" 2>&1
}

B1=(
"groundnut-oil|Professional product photograph of an amber glass bottle of golden wood-pressed groundnut oil with a black screw cap, centered on a rustic dark walnut wooden table. $LABEL. Around the base: a small wooden bowl of raw red-skinned peanuts, a few scattered peanut shells and a corner of woven jute mat. Warm dark rustic background with soft bokeh. $CAM"
"coconut-oil|Professional product photograph of a tall clear glass bottle of pale-golden virgin coconut oil with a black cap, centered on a weathered teak wood table. $LABEL. Around the base: a fresh halved coconut with white flesh, a small heap of white coconut pieces, one green coconut leaf. Warm rustic background. $CAM"
"sunflower-oil|Professional product photograph of an amber glass bottle of light golden sunflower oil with a black cap, centered on a rustic dark wooden table. $LABEL. Around the base: one small sunflower head leaning against the bottle, a sprinkle of grey sunflower seeds on the wood. $CAM"
"safflower-oil|Professional product photograph of an amber glass bottle of golden safflower oil with a black cap, centered on a rustic walnut table. $LABEL. Around the base: a pinch of dried orange safflower petals and a few safflower seeds scattered on the wood. $CAM"
)
B2=(
"sesame-oil|Professional product photograph of a dark amber glass bottle of deep brown sesame oil with a black cap, centered on a dark rustic wooden press table. $LABEL. Around the base: a small wooden spoon spilling black sesame seeds, a tiny ceramic bowl of white sesame seeds. $CAM"
"nuvupappu|Professional product photograph of an amber glass bottle of golden nuvupappu oil with a black cap, centered on a rustic wooden table. $LABEL. Around the base: a small wooden bowl of roasted peanuts mixed with sesame seeds, scattered seeds on the wood. $CAM"
"castor-oil|Professional product photograph of a dark green glass bottle of thick pale castor oil with a black cap, centered on a rustic dark wood table. $LABEL. Around the base: dried castor bean seed pods and glossy dark green castor leaves. $CAM"
"mustard-oil|Professional product photograph of a dark amber glass bottle of deep golden mustard oil with a black cap, centered on a rustic wooden table. $LABEL. Around the base: a small brass bowl heaped with black mustard seeds, a few seeds scattered. $CAM"
)
B3=(
"buffalo-ghee|Professional product photograph of a clear glass jar of creamy pale-golden buffalo ghee with a gold-toned metal lid, centered on a rustic dark walnut table. The jar has a completely blank, plain pure-white matte paper label affixed flat on its front, facing the camera, with no text or design on it. Beside it: a small wooden bilona churner and a wooden spoon with a scoop of grainy ghee. $CAM"
"cow-ghee|Professional product photograph of a clear glass jar of rich golden grainy cow ghee with a gold-toned metal lid, centered on a rustic teak table. The jar has a completely blank, plain pure-white matte paper label affixed flat on its front, facing the camera, with no text or design on it. Beside it: a wooden spoon resting with a soft scoop of ghee. $CAM"
"honey|Professional product photograph of a squat clear glass jar of raw amber multi-floral honey with a gold-toned lid, centered on a rustic dark wood table. The jar has a completely blank, plain pure-white matte paper label affixed flat on its front, facing the camera, with no text or design on it. A wooden honey dipper leans on the jar with honey slowly dripping, and a chunk of golden honeycomb sits beside the jar. $CAM"
)
B4=(
"jaggery-powder|Professional product photograph of a clear glass jar filled with dark brown jaggery powder with a black lid, centered on a rustic wooden table. The jar has a completely blank, plain pure-white matte paper label affixed flat on its front, facing the camera, with no text or design on it. Around the base: a rough block of golden jaggery and a short piece of fresh sugarcane. $CAM"
"coconut-powder|Professional product photograph of a clear glass jar of fine snow-white desiccated coconut powder with a black lid, centered on a rustic wooden table. The jar has a completely blank, plain pure-white matte paper label affixed flat on its front, facing the camera, with no text or design on it. Around the base: fresh white coconut flakes and a piece of coconut shell. $CAM"
)

for item in "${B1[@]}"; do name="${item%%|*}"; prompt="${item#*|}"; gen "$name" "$prompt" & done; wait; echo "batch1 done"
for item in "${B2[@]}"; do name="${item%%|*}"; prompt="${item#*|}"; gen "$name" "$prompt" & done; wait; echo "batch2 done"
for item in "${B3[@]}"; do name="${item%%|*}"; prompt="${item#*|}"; gen "$name" "$prompt" & done; wait; echo "batch3 done"
for item in "${B4[@]}"; do name="${item%%|*}"; prompt="${item#*|}"; gen "$name" "$prompt" & done; wait; echo "batch4 done"
ls -la public/products-v2/