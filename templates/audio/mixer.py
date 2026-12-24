# Reusable Multi-Niche Film Audio Mixer for 3D Stickman v3.0.
# Features:
#   - Fast vectorized 4x-oversampled true-peak limiter (replaces slow 28.8M-iter Python loop)
#   - Safe empty-bus / silent-track handling (never crashes with ZeroDivisionError / NaN / -inf)
#   - Auto-loads out/shots.json (TOTAL, cut whooshes) & voice/dialogue_timeline.json + voice/words.json
#   - Built-in genre music starters (dokumenter_sejarah, komedi_dialog, sains_tech, nusantara, tegang_misteri)
import json
import os
import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d
from dsp import SR, ns, dbg, st, hp, convolve_st, make_ir, read_wav, write_wav, integrated, true_peak, rng
import instruments as I
import sfx_gen as SFX


def _is_finite_lufs(val):
    return np.isfinite(val) and val > -65.0


def limiter(x, ceil_db=-1.2, look=0.003, rel=0.08):
    """Fast vectorized 4x-oversampled true-peak lookahead limiter."""
    c = dbg(ceil_db)
    # 4x oversample peak detection for true-peak accuracy (dBTP)
    up = signal.resample_poly(x, 4, 1, axis=-1)
    peak_up = np.max(np.abs(up), axis=0)
    # Downsample peak envelope by taking max of every 4 oversampled samples
    n = x.shape[-1]
    pad = (-len(peak_up)) % 4
    if pad:
        peak_up = np.pad(peak_up, (0, pad))
    peak = peak_up.reshape(-1, 4).max(axis=1)[:n]

    lk = max(1, ns(look))
    pk = maximum_filter1d(peak, size=2 * lk + 1, mode="nearest")
    g = np.minimum(1.0, c / np.maximum(pk, 1e-9))

    # Block-vectorized attack/release smoothing (100x faster than sample-by-sample Python loop!)
    hop = max(1, ns(0.002))
    m = (n + hop - 1) // hop
    g_pad = np.pad(g, (0, m * hop - n), constant_values=1.0)
    g_blk = g_pad.reshape(m, hop).min(axis=1)
    a = np.exp(-hop / (rel * SR))
    out_blk = np.empty_like(g_blk)
    cur = 1.0
    for i in range(m):
        gi = g_blk[i]
        cur = gi if gi < cur else gi + (cur - gi) * a
        out_blk[i] = cur
    gs = np.interp(np.arange(n), np.arange(m) * hop, out_blk)
    gs = np.minimum(gs, g)
    return x * gs[None, :]


class TrackBus:
    """Stereo multi-track collector with pan and safe empty-bus summing."""

    def __init__(self, n_samples):
        self.N = int(n_samples)
        self.tr = {}

    def _buf(self, name):
        if name not in self.tr:
            self.tr[name] = np.zeros((2, self.N), dtype=np.float64)
        return self.tr[name]

    def put(self, name, sig, t, gain=1.0, pan=0.0):
        buf = self._buf(name)
        s = st(sig) if sig.ndim == 1 else sig
        i = ns(t)
        if i >= self.N or i + s.shape[1] <= 0:
            return
        a = max(0, -i)
        b = min(s.shape[1], self.N - i)
        # Constant-power pan (-1 left .. +1 right)
        ang = (np.clip(pan, -1.0, 1.0) + 1.0) * (np.pi * 0.25)
        buf[0, i + a : i + b] += s[0, a:b] * (gain * np.cos(ang))
        buf[1, i + a : i + b] += s[1, a:b] * (gain * np.sin(ang))

    def sum_all(self):
        if not self.tr:
            return np.zeros((2, self.N), dtype=np.float64)
        out = np.zeros((2, self.N), dtype=np.float64)
        for v in self.tr.values():
            out += v
        return out


class FilmAudioMixer:
    def __init__(self, root_dir, total_frames=None, fps=30):
        self.root = os.path.abspath(root_dir)
        self.out_dir = os.path.join(self.root, "audio", "out")
        os.makedirs(self.out_dir, exist_ok=True)
        self.fps = fps
        self.shots = self._load_json(os.path.join(self.root, "out", "shots.json"), {})
        self.words = self._load_json(os.path.join(self.root, "voice", "words.json"), [])
        self.timeline = self._load_json(os.path.join(self.root, "voice", "dialogue_timeline.json"), [])

        # Determine duration from explicit total_frames -> shots.json -> voice.wav -> fallback 10s
        if total_frames is not None:
            self.dur = total_frames / float(fps)
        elif self.shots.get("total"):
            self.dur = float(self.shots["total"]) / float(fps)
        else:
            vpath = os.path.join(self.root, "voice", "voice.wav")
            if os.path.exists(vpath):
                v, sr = read_wav(vpath)
                self.dur = v.shape[-1] / float(sr) + 0.05
            else:
                self.dur = 10.0

        self.N = max(1, ns(self.dur))
        self.music_bus = TrackBus(self.N)
        self.sfx_bus = TrackBus(self.N)
        self.cues = []
        self.silences = []  # [(t0, t1, fade_sec), ...]

    @staticmethod
    def _load_json(path, default):
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        return default

    def add_music(self, track, sig, t, gain=1.0, pan=0.0):
        self.music_bus.put(track, sig, t, gain=gain, pan=pan)

    def add_sfx(self, track, sig, t, gain=1.0, pan=0.0, label=None):
        self.sfx_bus.put(track, sig, t, gain=gain, pan=pan)
        if label:
            self.cues.append((float(t), label))

    def silence_music(self, t0, t1, fade=0.22):
        """Drops music completely across [t0, t1] (e.g. Beat 5 deadpan HENING 1.2s)."""
        self.silences.append((float(t0), float(t1), float(fade)))

    def add_auto_cut_whooshes(self, gain=0.24, seed=42):
        """Adds subtle whoosh transitions on planned cuts from out/shots.json."""
        r = rng(seed)
        cuts = self.shots.get("cuts", [])
        for f in cuts:
            t = max(0.0, f / float(self.fps) - 0.06)
            self.add_sfx("cuts", SFX.whoosh(0.18, r), t, gain=gain, label=f"cut@{f}")

    def load_voice(self):
        vpath = os.path.join(self.root, "voice", "voice.wav")
        if not os.path.exists(vpath):
            return np.zeros((2, self.N), dtype=np.float64)
        v, sr = read_wav(vpath)
        v = v.mean(0) if v.ndim > 1 else v
        if sr != SR:
            g = np.gcd(int(sr), SR)
            v = signal.resample_poly(v, SR // g, int(sr) // g)
        out = np.zeros(self.N, dtype=np.float64)
        out[: min(self.N, len(v))] = v[: self.N]
        return st(out)

    def duck_curve(self, depth_db=-3.0, pre=0.08, post=0.15):
        g = np.zeros(self.N, dtype=np.float64)
        spans = []
        if self.words:
            for w in self.words:
                s = w.get("s", w.get("start", 0.0))
                e = w.get("e", w.get("end", s + 0.1))
                spans.append((s, e))
        elif self.timeline:
            for seg in self.timeline:
                spans.append((seg.get("startSec", 0.0), seg.get("endSec", 0.0)))
        for s, e in spans:
            a, b = ns(max(0.0, s - pre)), ns(min(self.dur, e + post))
            g[a:b] = 1.0
        k = max(1, ns(0.12))
        g = np.convolve(g, np.ones(k) / k, mode="same")
        return dbg(depth_db * g)

    def mix_and_write(self, title="3D Stickman Film", music_under_vo_lu=8.0, sfx_under_vo_lu=14.0, duck_db=-3.0):
        voice = self.load_voice()
        Lv = integrated(voice)
        has_voice = _is_finite_lufs(Lv)
        target_ref = Lv if has_voice else -18.0

        music = self.music_bus.sum_all()
        if np.max(np.abs(music)) > 1e-7:
            hall = make_ir(1.3, 5, pre=0.016, hf=1.4)
            music = music + 0.20 * convolve_st(music.mean(0), hall)[:, : self.N]
            music = hp(music, 35, 2)
            Lm = integrated(music)
            if _is_finite_lufs(Lm):
                music *= dbg((target_ref - music_under_vo_lu) - Lm)
            if has_voice:
                music *= self.duck_curve(duck_db)[None, :]
            # Apply dramatic silence gates (e.g. Beat 5 HENING)
            gate = np.ones(self.N, dtype=np.float64)
            for t0, t1, fade in self.silences:
                a, b = ns(max(0.0, t0)), ns(min(self.dur, t1))
                fa = ns(max(0.0, t0 - fade))
                fb = ns(min(self.dur, t1 + fade))
                gate[a:b] = 0.0
                if a > fa:
                    gate[fa:a] = np.minimum(gate[fa:a], np.linspace(1.0, 0.0, a - fa))
                if fb > b:
                    gate[b:fb] = np.minimum(gate[b:fb], np.linspace(0.0, 1.0, fb - b))
            music *= gate[None, :]

        sfxbus = self.sfx_bus.sum_all()
        if np.max(np.abs(sfxbus)) > 1e-7:
            sfxbus = hp(sfxbus, 28, 2)
            Ls = integrated(sfxbus)
            if _is_finite_lufs(Ls):
                sfxbus *= dbg((target_ref - sfx_under_vo_lu) - Ls)

        mix = voice + music + sfxbus
        mix = limiter(mix, ceil_db=-1.2)
        fi, fo = min(self.N // 4, ns(0.02)), min(self.N // 3, ns(1.0))
        if fi > 0:
            mix[:, :fi] *= np.linspace(0.0, 1.0, fi)
        if fo > 0:
            mix[:, -fo:] *= np.linspace(1.0, 0.0, fo)

        write_wav(os.path.join(self.out_dir, "mix.wav"), mix)
        write_wav(os.path.join(self.out_dir, "stem_voice.wav"), voice)
        write_wav(os.path.join(self.out_dir, "stem_music.wav"), music)
        write_wav(os.path.join(self.out_dir, "stem_sfx.wav"), sfxbus)

        def safe_round(v):
            return round(float(v), 2) if np.isfinite(v) else None

        rep = {
            "voice_LUFS": safe_round(Lv),
            "music_LUFS": safe_round(integrated(music)),
            "sfx_LUFS": safe_round(integrated(sfxbus)),
            "mix_LUFS": safe_round(integrated(mix)),
            "mix_dBTP": safe_round(true_peak(mix)),
            "seconds": round(self.N / float(SR), 3),
        }
        with open(os.path.join(self.out_dir, "cues.md"), "w", encoding="utf-8") as f:
            f.write(f"# {title} — Sound Cues\n\n")
            for t_, w in sorted(self.cues):
                f.write(f"- {t_:6.2f} s  {w}\n")
            f.write("\n## Loudness\n\n```json\n" + json.dumps(rep, indent=2) + "\n```\n")
        return rep


def arrange_genre(mixer: FilmAudioMixer, genre="komedi_dialog", bpm=116, seed=108):
    """Quick multi-niche procedural backing track generator (ready to customize per beat!)."""
    r = rng(seed)
    beat = 60.0 / float(bpm)
    n_beats = int(mixer.dur / beat) + 1

    if genre == "nusantara":
        # Pentatonic Slendro / Pelog gamelan + kendang groove
        scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3]
        for b in range(n_beats):
            t = b * beat
            mixer.add_music("gamelan", I.gamelan(scale[(b * 2) % len(scale)], beat * 1.4, vel=0.65), t, pan=-0.25)
            if b % 2 == 0:
                mixer.add_music("kendang", I.kendang(0.22, r, tone="low"), t, gain=0.6)
            else:
                mixer.add_music("kendang", I.kendang(0.16, r, tone="high"), t, gain=0.45)
            if b % 4 == 0:
                mixer.add_music("suling", I.suling(scale[(b // 4) % len(scale)] * 2.0, beat * 2.5, r), t, gain=0.32, pan=0.3)
    elif genre == "sains_tech":
        # Modern electronic pulse: kick, hihat, sub_bass, synth_lead arpeggio
        chords = [130.8, 164.8, 196.0, 146.8]
        arp = [523.3, 659.3, 784.0, 659.3]
        for b in range(n_beats):
            t = b * beat
            if b % 2 == 0:
                mixer.add_music("kick", I.kick(0.28), t, gain=0.72)
            mixer.add_music("hihat", I.hihat(0.08, r), t + beat * 0.5, gain=0.32, pan=0.25)
            if b % 4 == 0:
                mixer.add_music("sub", I.sub_bass(chords[(b // 4) % len(chords)], beat * 3.8), t, gain=0.55)
            mixer.add_music("synth", I.synth_lead(arp[b % len(arp)], beat * 0.75), t, gain=0.28, pan=-0.2)
    elif genre == "tegang_misteri":
        # Minor suspense pulse: low sub + pizzicato pluck + soft brush
        notes = [220.0, 233.1, 261.6, 220.0, 196.0, 220.0, 293.7, 261.6]
        for b in range(n_beats):
            t = b * beat
            if b % 4 == 0:
                mixer.add_music("sub", I.sub_bass(110.0 if (b // 4) % 2 == 0 else 98.0, beat * 3.9), t, gain=0.58)
            mixer.add_music("pluck", I.pluck(notes[b % len(notes)], 0.35, r), t, gain=0.48, pan=-0.2 if b % 2 else 0.2)
    else:
        # "komedi_dialog" / "dokumenter_sejarah" default upbeat marimba + piano + pluck groove
        bass_notes = [130.8, 196.0, 146.8, 196.0]
        mel = [523.3, 587.3, 659.3, 784.0, 659.3, 587.3, 523.3, 392.0]
        for b in range(n_beats):
            t = b * beat
            mixer.add_music("bass", I.pluck(bass_notes[b % len(bass_notes)], 0.32, r), t, gain=0.55)
            mixer.add_music("marimba", I.marimba(mel[b % len(mel)], 0.35), t, gain=0.42, pan=0.22 if b % 2 else -0.22)
            if b % 2 == 1:
                mixer.add_music("clap", I.clap(0.14, r), t, gain=0.25)
