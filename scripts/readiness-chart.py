#!/usr/bin/env python3
"""QA coverage chart for the deployment readiness report (FG-1 Forest Mint)."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.font_manager as fm
import matplotlib.pyplot as plt

for p in [
    "/usr/share/fonts/truetype/chinese/NotoSansSC-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]:
    try:
        fm.fontManager.addfont(p)
    except Exception:
        pass
plt.rcParams["font.sans-serif"] = ["DejaVu Sans", "Noto Sans SC"]
plt.rcParams["axes.unicode_minus"] = False

modules = [
    "K. SEO, policies & cron",
    "J. Uploads (photo validation)",
    "I. Customer data isolation",
    "H. Concurrency - stock safety",
    "G. Admin 2FA (TOTP)",
    "F. Inventory, recalls, reports",
    "E. RBAC - 4 roles + customer",
    "D. Returns -> refunds",
    "C. Payments, webhooks, idempotency",
    "B. Orders, pricing & stock",
    "A. Buyer authentication",
]
counts = [5, 4, 3, 4, 8, 16, 13, 11, 16, 9, 13]
ACCENT = "#2A7A65"

fig, ax = plt.subplots(figsize=(7.6, 4.4), constrained_layout=True)
bars = ax.barh(modules, counts, color=ACCENT, height=0.62, zorder=3)
for b, v in zip(bars, counts):
    ax.text(b.get_width() + 0.25, b.get_y() + b.get_height() / 2, str(v),
            va="center", ha="left", fontsize=9, color="#1C2A26")
ax.set_xlabel("Checks passed (all green)", fontsize=10)
ax.set_xlim(0, 19)
ax.grid(axis="x", color="#C5D8D0", linewidth=0.7, zorder=0)
ax.spines[["top", "right"]].set_visible(False)
ax.spines[["left", "bottom"]].set_color("#687078")
ax.tick_params(labelsize=9, colors="#1C2A26")
fig.savefig("/home/z/my-project/download/qa-coverage.png", dpi=200)
print("chart saved")
