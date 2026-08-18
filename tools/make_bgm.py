#!/usr/bin/env python3
"""BGM 8曲をコード生成する(numpy → 16bit WAV)。
差し替え用の仮BGM。assets/audio/bgm/*.wav に出力し、src/assets.js の AUDIO はこれを参照。
再生成: python3 tools/make_bgm.py
"""
import numpy as np, wave, os, math, random

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'audio', 'bgm')

def note(f, dur, wave_='tri', vol=0.3, attack=0.01, release=0.15):
    n = int(SR * dur); t = np.arange(n) / SR
    if wave_ == 'sine': w = np.sin(2 * np.pi * f * t)
    elif wave_ == 'tri': w = 2 * np.abs(2 * ((t * f) % 1) - 1) - 1
    elif wave_ == 'saw': w = 2 * ((t * f) % 1) - 1
    elif wave_ == 'square': w = np.sign(np.sin(2 * np.pi * f * t)) * 0.6
    elif wave_ == 'noise': w = np.random.uniform(-1, 1, n)
    else: w = np.sin(2 * np.pi * f * t)
    env = np.ones(n)
    a = int(SR * attack); r = int(SR * release)
    if a: env[:a] = np.linspace(0, 1, a)
    if r and r < n: env[-r:] = np.linspace(1, 0, r)
    return w * env * vol

def midi(m): return 440.0 * 2 ** ((m - 69) / 12)

def render(seq, total, wave_='tri', vol=0.25, release=0.2):
    """seq: list of (start_sec, midi_or_None, dur)"""
    buf = np.zeros(int(SR * total))
    for st, m, d in seq:
        if m is None: continue
        s = int(SR * st); w = note(midi(m), d, wave_, vol, release=release)
        e = min(len(buf), s + len(w)); buf[s:e] += w[:e - s]
    return buf

def lowpass(x, alpha=0.15):
    y = np.zeros_like(x); acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc); y[i] = acc
    return y

def reverb(x, delay=0.11, decay=0.35, taps=3):
    y = x.copy(); d = int(SR * delay)
    for k in range(1, taps + 1):
        s = d * k
        if s < len(x): y[s:] += x[:-s] * (decay ** k)
    return y

def save(name, buf):
    buf = buf / (np.max(np.abs(buf)) + 1e-9) * 0.85
    pcm = (buf * 32767).astype(np.int16)
    os.makedirs(OUT, exist_ok=True)
    with wave.open(os.path.join(OUT, name), 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print('wrote', name, f'{len(buf)/SR:.1f}s')

def chords(prog, beat, bars_per_chord=1, wave_='tri', vol=0.12, arp=False, octave=0):
    seq = []; t = 0
    for ch in prog:
        for _ in range(bars_per_chord):
            if arp:
                for i in range(8):
                    seq.append((t + i * beat / 2, ch[i % len(ch)] + octave + (12 if i >= 4 else 0), beat / 2))
            else:
                for m in ch: seq.append((t, m + octave, beat * 4))
            t += beat * 4
    return seq, t

def bass(prog, beat, bars_per_chord=1, pattern=(0, None, 0, 7)):
    seq = []; t = 0
    for ch in prog:
        for _ in range(bars_per_chord):
            root = ch[0] - 24
            for i, p in enumerate(pattern):
                if p is not None: seq.append((t + i * beat, root + p, beat * 0.9))
            t += beat * 4
    return seq, t

def melody(scale, beat, total, seed, density=0.7, lo=0, hi=14, step_bias=0.7):
    rnd = random.Random(seed); seq = []; t = 0; idx = 7
    while t < total:
        d = rnd.choice([beat, beat, beat * 2, beat / 2])
        if rnd.random() < density:
            if rnd.random() < step_bias: idx += rnd.choice([-2, -1, 1, 2])
            else: idx = rnd.randint(lo, hi)
            idx = max(lo, min(hi, idx))
            m = scale[idx % 7] + 12 * (idx // 7)
            seq.append((t, m, d * 0.95))
        t += d
    return seq

def drums(beat, total, kick=(0, 2), hat=True, vol=0.18):
    buf = np.zeros(int(SR * total)); t = 0
    while t < total:
        for i in range(4):
            s = int(SR * (t + i * beat))
            if i in kick:
                k = note(60, 0.12, 'sine', vol, release=0.1) * np.linspace(1, 0.2, int(SR * 0.12))
                e = min(len(buf), s + len(k)); buf[s:e] += k[:e - s]
            if hat:
                h = note(0, 0.03, 'noise', vol * 0.35, release=0.02)
                e = min(len(buf), s + len(h)); buf[s:e] += h[:e - s]
        t += beat * 4
    return buf

# 音階(MIDI)
def scale(root, kind):
    steps = {'minor': [0, 2, 3, 5, 7, 8, 10], 'dorian': [0, 2, 3, 5, 7, 9, 10], 'major': [0, 2, 4, 5, 7, 9, 11],
             'phrygian': [0, 1, 3, 5, 7, 8, 10], 'harm': [0, 2, 3, 5, 7, 8, 11]}[kind]
    return [root + s for s in steps]

def track_title():
    beat = 0.5; A = 57
    prog = [[A, A + 3, A + 7], [A - 4, A - 1, A + 3], [A - 2, A + 2, A + 5], [A - 5, A - 2, A + 2]]
    c, total = chords(prog * 2, beat, wave_='tri', vol=0.10)
    b, _ = bass(prog * 2, beat)
    m = melody(scale(A, 'minor'), beat, total, 1, 0.55, 5, 16)
    x = render(c, total, 'tri', 0.10) + render(b, total, 'sine', 0.22, 0.1) + reverb(render(m, total, 'square', 0.07, 0.25))
    return x

def track_map():
    beat = 0.55; D = 62
    prog = [[D, D + 3, D + 7], [D + 5, D + 8, D + 12], [D + 3, D + 7, D + 10], [D - 2, D + 2, D + 5]]
    c, total = chords(prog * 2, beat, wave_='tri', vol=0.09, arp=True)
    b, _ = bass(prog * 2, beat, pattern=(0, None, None, 0))
    m = melody(scale(D, 'dorian'), beat * 2, total, 7, 0.4, 7, 15)
    return lowpass(render(c, total, 'tri', 0.09, 0.15), 0.25) + render(b, total, 'sine', 0.2, 0.15) + reverb(render(m, total, 'sine', 0.09, 0.3))

def track_base():
    beat = 0.6; G = 55
    prog = [[G, G + 4, G + 7], [G - 3, G, G + 4], [G + 2, G + 5, G + 9], [G - 5, G - 2, G + 2]]
    c, total = chords(prog * 2, beat, wave_='tri', vol=0.09)
    b, _ = bass(prog * 2, beat, pattern=(0, None, 7, None))
    m = melody(scale(G, 'major'), beat, total, 3, 0.45, 7, 14)
    return lowpass(render(c, total, 'tri', 0.09), 0.2) + render(b, total, 'sine', 0.2, 0.15) + reverb(render(m, total, 'tri', 0.08, 0.2))

def track_battle():
    beat = 0.32; E = 52
    prog = [[E, E + 3, E + 7], [E, E + 3, E + 7], [E - 2, E + 1, E + 5], [E - 4, E - 1, E + 3]]
    c, total = chords(prog * 2, beat, wave_='saw', vol=0.06, arp=True)
    b, _ = bass(prog * 2, beat, pattern=(0, 0, 0, 0))
    m = melody(scale(E, 'phrygian'), beat, total, 5, 0.75, 7, 18, 0.6)
    return lowpass(render(c, total, 'saw', 0.06, 0.05), 0.4) + render(b, total, 'square', 0.13, 0.05) + render(m, total, 'square', 0.07, 0.08) + drums(beat, total, kick=(0, 2, 3))

def track_hero():
    beat = 0.45; C = 60
    prog = [[C, C + 3, C + 7], [C - 4, C - 1, C + 3], [C - 2, C + 1, C + 5], [C - 5, C - 1, C + 2]]
    c, total = chords(prog * 2, beat, wave_='saw', vol=0.05)
    b, _ = bass(prog * 2, beat, pattern=(0, None, 0, None))
    m = melody(scale(C, 'harm'), beat, total, 11, 0.6, 7, 16, 0.75)
    return lowpass(render(c, total, 'saw', 0.05), 0.15) + render(b, total, 'sine', 0.22, 0.1) + reverb(render(m, total, 'tri', 0.1, 0.25), 0.16, 0.4) + drums(beat, total, kick=(0,), hat=False, vol=0.25)

def track_tavern():
    beat = 0.42; F = 53
    prog = [[F, F + 4, F + 7], [F + 5, F + 9, F + 12], [F - 5, F - 1, F + 2], [F, F + 4, F + 7]]
    c, total = chords(prog * 2, beat, wave_='tri', vol=0.1)
    b, _ = bass(prog * 2, beat, pattern=(0, 7, 0, 7))
    m = melody(scale(F, 'major'), beat / 2, total, 13, 0.7, 7, 16, 0.8)
    return render(c, total, 'tri', 0.1) + render(b, total, 'tri', 0.18, 0.1) + render(m, total, 'square', 0.06, 0.1) + drums(beat, total, kick=(0, 2), vol=0.12)

def track_throne():
    beat = 0.7; A = 45
    prog = [[A, A + 3, A + 7], [A - 1, A + 3, A + 6], [A - 2, A + 1, A + 5], [A - 4, A - 1, A + 3]]
    c, total = chords(prog * 2, beat, wave_='saw', vol=0.05)
    b, _ = bass(prog * 2, beat, pattern=(0, None, None, None))
    m = melody(scale(A + 12, 'harm'), beat * 2, total, 17, 0.35, 7, 14)
    return lowpass(render(c, total, 'saw', 0.05, 0.3), 0.12) + render(b, total, 'sine', 0.25, 0.3) + reverb(render(m, total, 'sine', 0.09, 0.4), 0.2, 0.45)

def track_ending():
    beat = 0.65; C = 60
    prog = [[C, C + 4, C + 7], [C - 3, C, C + 4], [C - 5, C - 1, C + 2], [C - 7, C - 3, C]]
    c, total = chords(prog * 2, beat, wave_='tri', vol=0.1)
    b, _ = bass(prog * 2, beat, pattern=(0, None, None, None))
    m = melody(scale(C, 'major'), beat, total, 19, 0.5, 7, 15)
    return lowpass(render(c, total, 'tri', 0.1, 0.3), 0.2) + render(b, total, 'sine', 0.2, 0.3) + reverb(render(m, total, 'sine', 0.1, 0.35), 0.18, 0.4)

if __name__ == '__main__':
    np.random.seed(1)
    for name, fn in [('bgm_title', track_title), ('bgm_map', track_map), ('bgm_base', track_base), ('bgm_battle', track_battle),
                     ('bgm_hero', track_hero), ('bgm_tavern', track_tavern), ('bgm_throne', track_throne), ('bgm_ending', track_ending)]:
        save(name + '.wav', fn())
