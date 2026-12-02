import sys, json
sys.path.insert(0, '/home/z/my-project/scripts')
from render_label import render_label
specs = json.load(open('/home/z/my-project/scripts/label-art/specs.json'))
for s in specs:
    im = render_label(s['name'], s['origin'], eyebrow=s['eyebrow'], material=s['material'], telugu=s.get('telugu'), net=s['net'], aspect=s['aspect'], width=1150)
    im.save(f"/home/z/my-project/scripts/label-art/{s['slug']}.png")
    print('art', s['slug'])
