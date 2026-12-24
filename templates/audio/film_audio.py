# Starter Film Audio Script (3D Stickman v3.0 — powered by mixer.py).
# Run from project root or audio/ folder: `python audio/film_audio.py`
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from dsp import rng
import sfx_gen as SFX
from mixer import FilmAudioMixer, arrange_genre

ROOT = os.path.abspath(os.path.join(HERE, ".."))

if __name__ == "__main__":
    mixer = FilmAudioMixer(ROOT, fps=30)
    r = rng(300)

    # 1. Backing track by genre ("komedi_dialog" | "dokumenter_sejarah" | "sains_tech" | "nusantara" | "tegang_misteri")
    arrange_genre(mixer, genre="komedi_dialog", bpm=116, seed=300)

    # 2. Automatic subtle whooshes on planned cuts from out/shots.json
    mixer.add_auto_cut_whooshes(gain=0.22, seed=42)

    # 3. Impact SFX synced to KICKS from out/shots.json
    for kf in mixer.shots.get("kicks", []):
        t_kick = kf / float(mixer.fps)
        mixer.add_sfx("kicks", SFX.bonk(r), t_kick, gain=0.75, label=f"kick@{kf}")

    # 4. Example Beat 5 deadpan silence (uncomment & adjust timestamps to match your voice/words.json):
    # mixer.silence_music(49.0, 50.2)

    rep = mixer.mix_and_write(title="3D Stickman v3.0 Film")
    print(json.dumps(rep, indent=2))
