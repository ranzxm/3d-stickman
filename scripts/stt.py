# Word-level timing extractor from voice-over (faster-whisper, v3.0).
# Usage:
#   python scripts/stt.py voice/voice.wav voice/words.json [lang=id] ["prompt kata sulit"] [--model medium] [--device auto|cuda|cpu] [--timeline voice/dialogue_timeline.json]
import argparse
import json
import os
import subprocess
import numpy as np
from faster_whisper import WhisperModel


def main():
    ap = argparse.ArgumentParser(description="Extract word timestamps from voice.wav into words.json")
    ap.add_argument("src", help="Input audio path (e.g. voice/voice.wav)")
    ap.add_argument("out", help="Output JSON path (e.g. voice/words.json)")
    ap.add_argument("lang", nargs="?", default="id", help="Language code (default: id)")
    ap.add_argument("prompt", nargs="?", default=None, help="Optional initial prompt for difficult names")
    ap.add_argument("--model", default="medium", help="Whisper model size (default: medium)")
    ap.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"], help="Execution device")
    ap.add_argument("--timeline", default=None, help="Optional voice/dialogue_timeline.json to enrich initial prompt")
    args = ap.parse_args()

    prompt_parts = [args.prompt] if args.prompt else []
    if args.timeline and os.path.exists(args.timeline):
        with open(args.timeline, "r", encoding="utf-8") as f:
            tl = json.load(f)
        entries = tl if isinstance(tl, list) else tl.get("entries", [])
        sample_text = " ".join(e.get("text", "") for e in entries[:12]).strip()
        if sample_text:
            prompt_parts.append(sample_text[:280])
    full_prompt = ", ".join(p for p in prompt_parts if p) or None

    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", args.src, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
        capture_output=True, check=True,
    ).stdout
    audio = np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0

    def transcribe(model):
        segs, _ = model.transcribe(
            audio, language=args.lang, word_timestamps=True, beam_size=5, vad_filter=False, initial_prompt=full_prompt
        )
        return [{"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)} for s in segs for w in s.words]

    if args.device == "cpu":
        words = transcribe(WhisperModel(args.model, device="cpu", compute_type="int8"))
    elif args.device == "cuda":
        words = transcribe(WhisperModel(args.model, device="cuda", compute_type="float16"))
    else:
        try:
            words = transcribe(WhisperModel(args.model, device="cuda", compute_type="float16"))
        except Exception as e:
            print("CUDA tidak bisa dipakai, jatuh ke CPU int8:", str(e)[:120])
            words = transcribe(WhisperModel(args.model, device="cpu", compute_type="int8"))

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False, indent=0)
    print(f"{len(words)} kata; selesai di {words[-1]['e'] if words else 0} s -> {args.out}")


if __name__ == "__main__":
    main()
