#!/bin/bash
# Dhara Naturals — bundle hero scenes: front product with blank white label,
# supporting products angled behind (labels away from camera).
cd /home/z/my-project
mkdir -p public/bundles

CAM="realistic professional food photography, 85mm lens, f/4, soft warm window light from the upper left, gentle shadows, shallow depth of field, subtle film grain, no text anywhere, no watermark"

z-ai image -p "Professional product photograph of a rustic wooden gift crate lined with jute cloth on a dark walnut table. At the FRONT of the crate stands one amber glass bottle of golden oil with a black cap and a completely blank pure-white paper label facing the camera straight-on (no text on it). BEHIND it, slightly blurred, a second amber oil bottle and a glass jar of brown powder are angled so their labels face away and are not visible. Scattered peanuts, sunflower seeds and a small jute pouch around the crate. $CAM" -o public/bundles/everyday-trio.png -s 1024x1024 > /tmp/b-everyday.log 2>&1
echo "1 done"

z-ai image -p "Professional product photograph of a round rustic wooden tray on a dark teak table. At the FRONT stands a clear glass jar of golden grainy ghee with a gold metal lid and a completely blank pure-white paper label facing the camera straight-on (no text on it). BEHIND it, slightly blurred, a squat honey jar and a dark amber oil bottle angled so their labels face away and are not visible. A wooden churner, a honey dipper and scattered seeds decorate the tray. $CAM" -o public/bundles/grandmother-pack.png -s 1024x1024 > /tmp/b-grandmother.log 2>&1
echo "2 done"

z-ai image -p "Professional product photograph of a large rustic wooden harvest crate lined with natural jute on a dark walnut table. At the FRONT of the crate stands one amber glass bottle of golden oil with a black cap and a completely blank pure-white paper label facing the camera straight-on (no text on it). BEHIND and around it, slightly blurred: a tall clear bottle of pale-golden coconut oil, a glass jar of golden ghee, a squat honey jar and a jar of brown jaggery powder, all angled so their labels face away and are not visible. Scattered peanuts, coconut pieces, sesame seeds and fresh leaves around the crate. $CAM" -o public/bundles/ganuga-family-box.png -s 1024x1024 > /tmp/b-family.log 2>&1
echo "3 done"

z-ai image -p "Professional product photograph of a festive rustic wooden box with a jute runner on a dark table, decorated with a few marigold flowers. At the FRONT stands one amber glass bottle of golden specialty oil with a black cap and a completely blank pure-white paper label facing the camera straight-on (no text on it). BEHIND it, slightly blurred, a glass jar of brown jaggery powder and a jar of golden ghee angled so their labels face away and are not visible. A small brass bowl of sesame seeds and jaggery blocks around the box. $CAM" -o public/bundles/festival-sweets-kit.png -s 1024x1024 > /tmp/b-festival.log 2>&1
echo "4 done"
ls -la public/bundles/