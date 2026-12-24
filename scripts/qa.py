# Strict Per-Frame Visual + Audio QA for 3D Stickman v3.0.
# Fixes v2.1 bugs:
#   - Separates planned cuts (shots.json) from unplanned large pops (diff > 0.22 outside planned cuts -> "pop_besar"!)
#   - Detects solid low-variance frames (std < 0.015 -> catches sky-only post-FX bugs or camera-inside-wall frames!)
#   - Fast seek-based (-ss) contact sheet extraction (no longer decodes entire 10-min video from frame 0 per shot!)
#   - Parses & validates LUFS and True Peak (fails if True Peak > -1.0 dBTP when --strict is set).
# Usage: python -I scripts/qa.py out/final.mp4 out/qa [out/shots.json] [--strict]
import json
import os
import re
import subprocess
import sys
import numpy as np

args = [a for a in sys.argv[1:] if not a.startswith("--")]
strict = "--strict" in sys.argv[1:]
if len(args) < 2:
    print("Pakai: python -I scripts/qa.py <video.mp4> <outdir> [shots.json] [--strict]", file=sys.stderr)
    sys.exit(1)

video, outdir = args[0], args[1]
shots_file = args[2] if len(args) > 2 else None
cfg = {}
if shots_file and os.path.exists(shots_file):
    with open(shots_file, "r", encoding="utf-8") as f:
        cfg = json.load(f)

os.makedirs(outdir, exist_ok=True)
probe_raw = subprocess.run(
    ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "csv=p=0", video],
    capture_output=True, text=True, check=True,
).stdout.strip().split(",")
vw, vh = int(probe_raw[0]), int(probe_raw[1])
fps_parts = probe_raw[2].split("/") if len(probe_raw) > 2 else ["30", "1"]
fps = float(fps_parts[0]) / max(1.0, float(fps_parts[1])) if len(fps_parts) == 2 else float(fps_parts[0])

W, H = (160, 90) if vw >= vh else (90, 160)
raw = subprocess.run(
    ["ffmpeg", "-v", "error", "-i", video, "-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
    capture_output=True, check=True,
).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32) / 255.0
n = len(fr)
mean = fr.mean((1, 2))
std = fr.std((1, 2))
diff = np.r_[0.0, np.abs(np.diff(fr, axis=0)).mean((1, 2))]

has_shots_cfg = bool(cfg.get("cuts") or cfg.get("shots"))
planned_cuts = set(cfg.get("cuts", []))
# Only infer cuts from diff > 0.22 if shots.json was NOT provided!
effective_cuts = planned_cuts if has_shots_cfg else {f for f in range(n) if diff[f] > 0.22}
xf = {int(k): int(v) for k, v in cfg.get("xfade", {}).items()}
flash = set()
for a in cfg.get("flash", []):
    flash |= set(range(int(a), int(a) + 5))

near_cut = lambda f: any(abs(f - c) <= 2 for c in effective_cuts) or any(c - x // 2 - 1 <= f <= c + x // 2 + 1 for c, x in xf.items())

issues = []
for f in range(n):
    if mean[f] < 0.04:
        issues.append((f, "hitam", round(float(mean[f]), 3)))
    elif mean[f] > 0.95 and f not in flash:
        issues.append((f, "putih", round(float(mean[f]), 3)))
    elif std[f] < 0.015 and f not in flash:
        issues.append((f, "polos_solid", round(float(std[f]), 4)))
    if f > 0 and not near_cut(f) and f not in flash:
        if diff[f] > 0.22 and has_shots_cfg:
            issues.append((f, "pop_besar", round(float(diff[f]), 3)))
        elif 0.09 < diff[f] <= 0.22:
            issues.append((f, "pop", round(float(diff[f]), 3)))

run = 0
for f in range(1, n):
    run = run + 1 if diff[f] < 0.0008 else 0
    if run == 12:
        issues.append((f - 11, "beku>=12", None))

# Audio loudness & True Peak check
lo = subprocess.run(
    ["ffmpeg", "-hide_banner", "-i", video, "-af", "ebur128=peak=true", "-f", "null", "-"],
    capture_output=True, text=True,
).stderr
summ = lo[lo.rfind("Summary:"):] if "Summary:" in lo else "tanpa audio"
lufs_m = re.search(r"I:\s*(-?[0-9.]+)\s*LUFS", summ)
peak_m = re.search(r"Peak:\s*(-?[0-9.]+)\s*dBFS", summ)
integrated_lufs = float(lufs_m.group(1)) if lufs_m else None
true_peak_db = float(peak_m.group(1)) if peak_m else None
if true_peak_db is not None and true_peak_db > -1.0:
    issues.append((-1, "audio_true_peak_tinggi", true_peak_db))

report = {
    "frames": n,
    "fps": round(fps, 3),
    "issues": issues,
    "audio": {"integrated_LUFS": integrated_lufs, "true_peak_dBTP": true_peak_db},
    "loudness": summ,
}
with open(os.path.join(outdir, "qa.json"), "w", encoding="utf-8") as f:
    json.dump(report, f, indent=2)

# Fast contact sheets using input seek (-ss) per shot window!
starts = sorted(set(cfg.get("shots", [])) or {0} | {c for c in effective_cuts if diff[c] > 0.22}) + [n]
starts = [s for i, s in enumerate(starts) if i == 0 or s - starts[i - 1] > 15]
scale_w = 480 if vw >= vh else 270
tile = "3x2" if vw >= vh else "6x1"
for i in range(len(starts) - 1):
    a, b = starts[i], starts[i + 1]
    t0 = max(0.0, a / fps)
    dur_s = max(0.2, (b - a) / fps)
    sample_fps = 6.0 / dur_s
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-ss", f"{t0:.3f}", "-t", f"{dur_s:.3f}", "-i", video,
            "-vf", f"fps={sample_fps:.4f},scale={scale_w}:-1,tile={tile}:padding=4",
            "-frames:v", "1", os.path.join(outdir, f"shot{i + 1:03d}.jpg"),
        ],
        check=True,
    )

print(f"{n} frame ({fps:.1f} fps), {len(issues)} masalah | LUFS={integrated_lufs} | Peak={true_peak_db} dBTP")
for x in issues[:40]:
    print(" ", x)
if strict and issues:
    sys.exit(1)
