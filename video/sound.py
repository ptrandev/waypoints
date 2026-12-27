# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = [
#   "kokoro-mlx==0.1.4",
#   "en-core-web-sm @ https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl#sha256=1932429db727d4bff3deed6b34cfc05df17794f4a52eeb26cf8928f7c1a0fb85",
#   "soundfile==0.14.0",
#   "torch<2.9",
# ]
# ///
"""Voice, timeline, music, and small sounds for the video. Every scene starts on a beat.

It reads script.md. It writes timeline.json, which sets the time of every picture, and build/mix.wav.
sound.py.lock pins every package.
"""

import json
import math
import os
import re
from pathlib import Path

import numpy as np
import soundfile

os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
import mlx.core as mx
from huggingface_hub import snapshot_download
from kokoro_mlx import KokoroTTS

HERE = Path(__file__).resolve().parent
BUILD = HERE / "build"
BUILD.mkdir(exist_ok=True)
SR, BEAT = 24000, 0.5
VOICE_MODEL = "mlx-community/Kokoro-82M-bf16"
VOICE_REVISION = "a71e4d38b236d968966a2002c4c895dbd12b1c3c"
VOICE = "af_heart"
VOICE_FILES = ["config.json", "kokoro-v1_0.safetensors", f"voices/{VOICE}.*"]
engine = KokoroTTS.from_pretrained(
    snapshot_download(VOICE_MODEL, revision=VOICE_REVISION, allow_patterns=VOICE_FILES)
)


def say(text):
    # The model adds random noise. One seed per sentence gives the same timing on every build.
    mx.random.seed(0)
    a = np.concatenate(
        [
            np.asarray(c).reshape(-1)
            for c in engine.generate_stream(text.replace("’", "'"), voice=VOICE, speed=1.1)
        ]
    )
    loud = np.flatnonzero(np.abs(a) > 0.012)
    return a[max(0, loud[0] - 400) : loud[-1] + 1000].astype(np.float32)


CARD = 1.6  # a title card
LEAD = {1: 0.5, 2: 0.5, 3: 1.4, 4: 1.4, 5: 1.4, 6: 1.4, 7: 0.55}
TAIL = {1: 0.6, 2: 0.5, 3: 1.0, 4: 0.7, 5: 1.0, 6: 0.8, 7: 2.0}
PAUSE, ASK = 0.45, 0.65  # silence after a sentence, and after a question


def script():
    out = []
    for row in (HERE / "script.md").read_text().splitlines():
        if h := re.match(r"## (\d+)\. (.+)", row):
            out.append({"scene": int(h[1]), "title": "" if h[2] == "No title" else h[2].strip(), "lines": []})
        elif row.startswith("- "):
            out[-1]["lines"].append(row[2:].strip())
    return out


t, voice, scenes = 0.0, [], []
for sc in script():
    n, start, at = sc["scene"], t, t + LEAD[sc["scene"]]
    group, cues, caps, gap = [], [], [], 0
    # A sentence is spoken alone. It can run over two script lines, and one line can hold two sentences.
    parts = [
        (i, x) for i, line in enumerate(sc["lines"]) for x in re.findall(r"[^.?!]+[.?!]*", line) if x.strip()
    ]
    for j, (i, x) in enumerate(parts):
        group.append((i, x.strip()))
        if re.search(r"[.?!]$", x.strip()) or j == len(parts) - 1:
            at += gap
            a = say(" ".join(g for _, g in group))
            d = len(a) / SR
            tot = sum(len(g) for _, g in group)
            voice.append((at, a))
            p = at
            for i, g in group:
                w = d * len(g) / tot
                c = {"start": round(p, 3), "end": round(p + w, 3), "text": g}
                caps.append(c)
                p += w
                if len(cues) == i:
                    cues.append({**c, "parts": [c["start"]]})
                else:
                    cues[i]["end"] = c["end"]
                    cues[i]["text"] += " " + g
                    cues[i]["parts"].append(c["start"])
            at += d
            gap = ASK if x.strip().endswith("?") else PAUSE
            group = []
    t = math.ceil((at + TAIL[n]) / BEAT) * BEAT
    scenes.append({"scene": n, "title": sc["title"], "start": start, "end": t, "cues": cues, "caps": caps})
N = int(t * SR)
v = np.zeros(N, np.float32)
for at, a in voice:
    i = int(at * SR)
    v[i : i + len(a)] += a[: N - i]
json.dump(
    {"scenes": scenes, "end": t, "card": CARD},
    open(HERE / "timeline.json", "w"),
    indent=1,
    ensure_ascii=False,
)

# music: I V vi IV, one chord a bar (2 s)
m = np.zeros(N + SR * 4, np.float32)
rng = np.random.default_rng(3)
hz = lambda k: 440 * 2 ** ((k - 69) / 12)


def add(at, s, g):
    i = int(at * SR)
    m[i : i + len(s)] += (s * g).astype(np.float32)[: max(0, len(m) - i)]


def tone(f, d, decay, parts):
    x = np.arange(int(d * SR)) / SR
    return sum(
        a * np.sin(2 * np.pi * f * k * x) * np.exp(-x * decay * (1 + 0.5 * (k - 1))) for k, a in parts
    ) * np.minimum(1, x / 0.004)


def pad(f, d):
    x = np.arange(int(d * SR)) / SR
    return (
        (
            np.sin(2 * np.pi * f * x)
            + 0.6 * np.sin(2 * np.pi * f * 1.004 * x)
            + 0.25 * np.sin(4 * np.pi * f * x)
        )
        * np.minimum(1, x / 0.3)
        * np.minimum(1, (d - x) / 0.35)
    )


def kick():
    x = np.arange(int(0.22 * SR)) / SR
    return np.sin(2 * np.pi * (48 * x + 60 * (1 - np.exp(-x * 28)) / 28)) * np.exp(-x * 16)


def hat(d):
    x = np.arange(int(d * SR)) / SR
    h = rng.standard_normal(len(x))
    h = np.diff(np.diff(h, prepend=0), prepend=0)
    return h * np.exp(-x * 70)


def clap():
    x = np.arange(int(0.14 * SR)) / SR
    h = np.diff(rng.standard_normal(len(x)), prepend=0)
    return h * np.exp(-x * 34)


chords = [(48, [60, 64, 67, 71]), (43, [59, 62, 67, 71]), (45, [60, 64, 69, 72]), (41, [60, 65, 69, 72])]
drop, out = scenes[1]["start"], scenes[-1]["start"]
pat = [0, 2, 1, 3, 2, 1, 3, 2]
for b in range(int(math.ceil(t / 2))):
    T = drop + (b - math.ceil(drop / 2)) * 2
    if T >= t - 0.5 or T < -2:
        continue
    root, ch = chords[b % 4]
    full = T >= drop - 0.01 and T < out - 0.01
    if T >= 0:
        for k in ch[:3]:
            add(T, pad(hz(k - 12), 2.2), 0.028)
    for s in range(8):
        a = T + s * 0.25
        if a < 0 or a >= t - 0.8:
            continue
        if full or s % 2 == 0:
            add(
                a,
                tone(hz(ch[pat[s]] + 12), 0.8, 7, [(1, 1), (4, 0.22), (2, 0.15)]),
                0.085 if s % 2 == 0 else 0.055,
            )
        if full and s % 2 == 0:
            add(a, kick(), 0.34 if s % 4 == 0 else 0.16)
        if full and s % 2:
            add(a, hat(0.07), 0.022)
        if full and s in (2, 6):
            add(a, clap(), 0.055)
        if full and s in (0, 3, 6):
            add(a, tone(hz(root - 12 + 12), 0.5, 6, [(1, 1), (2, 0.4)]), 0.17)
for k in (48, 60, 64, 67, 72):
    add(t - 1.6, tone(hz(k), 2.5, 2.2, [(1, 1), (2, 0.3)]), 0.1)
m = m[:N]
env = np.zeros(N, np.float32)
# hold the music low from the first word of a scene to its last, so the pauses stay quiet
for sc in scenes:
    env[int(max(0, sc["cues"][0]["start"] - 0.1) * SR) : int(sc["cues"][-1]["end"] * SR)] = 1
k = int(0.12 * SR)
c = np.cumsum(np.concatenate([[0], env]))
s = (c[np.minimum(N, np.arange(N) + k)] - c[np.maximum(0, np.arange(N) - k)]) / (2 * k)
m *= 1 - 0.75 * s
m[-int(0.5 * SR) :] *= np.linspace(1, 0, int(0.5 * SR))
fx = np.zeros(N + SR, np.float32)


def put(at, s, g):
    i = int(at * SR)
    fx[i : i + len(s)] += (s * g).astype(np.float32)


for sc in scenes[1:]:
    x = np.arange(int(0.35 * SR)) / SR
    w = rng.standard_normal(len(x))
    w = np.convolve(w, np.ones(12) / 12, "same") * np.sin(np.pi * x / 0.35) ** 2
    put(max(0, sc["start"] - 0.2), w, 0.22)
fx = fx[:N]

# A click sounds when the pointer or a finger taps, and a lower pop when a card or a message appears.
# promo.html moves the pictures at the same times, so change both together.
S = {s["scene"]: s for s in scenes}
L = lambda scene, line: S[scene]["cues"][line]["start"]


def pop(at, f, g):
    x = np.arange(int(0.09 * SR)) / SR
    s = np.sin(2 * np.pi * (f * x - f * 1.6 * x * x)) * np.exp(-x * 55) * g
    i = int(at * SR)
    fx[i : i + len(s)] += s[: len(fx) - i]


for at in (
    L(3, 1) + 0.55,
    L(3, 3) + 0.5,
    L(4, 3) + 0.8,
    L(6, 2) + 0.5,
    (S[6]["cues"][3]["parts"] + [L(6, 3) + 0.8])[1] + 0.3,
):
    pop(at, 1500, 0.2)
A = L(5, 2) - 0.45
for at in (A + 1.8, L(5, 3) + 0.25, L(5, 3) + 1.2, L(5, 4) - 0.05):
    pop(at, 760, 0.2)
for at in (L(2, 1) - 0.1, L(2, 2) - 0.05, L(2, 2) + 0.95, L(2, 4) - 0.05, L(2, 5) - 0.05):
    pop(at, 760, 0.2)
for i in range(7):
    pop(0.25 + i * (L(1, 2) + 0.05) / 7, 420 + 45 * i, 0.12)
soundfile.write(BUILD / "mix.wav", np.stack([v * 0.95 + m * 0.9 + fx] * 2, 1), SR)
for s in scenes:
    print(s["scene"], s["start"], s["end"], [round(c["start"], 2) for c in s["cues"]])
print("total", t, "voice share", round(sum(len(a) for _, a in voice) / N, 2))
