"""Small numpy DSP kit for the Ember Crypt sfx v2 prototype (no scipy needed)."""
import os, subprocess, functools
import numpy as np

SR = 44100
SRC = os.environ.get("EC_SFX_SRC", "/workspace/side-projects/ember-crypt-sfx-media/sources")
rng = np.random.default_rng(7)

@functools.lru_cache(maxsize=None)
def _load(rel):
    path = rel if rel.startswith("/") else os.path.join(SRC, rel)
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(out, dtype=np.float32).astype(np.float64)
    return x

def S(rel, start=0.0, dur=None, pitch=1.0, gain=0.0, trim=True, rev=False, lp=None, hp=None):
    """a source sample: trimmed of leading silence, optional slice / pitch (resample) / gain dB / filters"""
    x = _load(rel).copy()
    if trim:
        thr = 10 ** (-45 / 20) * max(1e-9, np.abs(x).max())
        nz = np.nonzero(np.abs(x) > thr)[0]
        if len(nz):
            x = x[max(0, nz[0] - 32): nz[-1] + 1]
    a = int(start * SR)
    x = x[a:] if dur is None else x[a:a + int(dur * SR)]
    if rev:
        x = x[::-1]
    if pitch != 1.0:
        x = resample(x, pitch)
    if lp or hp:
        x = filt(x, lp=lp, hp=hp)
    if dur is not None:
        x = fade(x, 0.002, min(0.03, len(x) / SR / 3))
    return x * db(gain)

def db(g):
    return 10 ** (g / 20)

def resample(x, r):
    n = int(len(x) / r)
    if n < 2:
        return x
    return np.interp(np.arange(n) * r, np.arange(len(x)), x)

def filt(x, lp=None, hp=None, order=2, bp=None, q=1.0):
    if len(x) == 0:
        return x
    n = 1 << int(np.ceil(np.log2(len(x) + 2048)))
    X = np.fft.rfft(x, n)
    f = np.fft.rfftfreq(n, 1 / SR) + 1e-6
    H = np.ones_like(f)
    if lp:
        H *= 1 / np.sqrt(1 + (f / lp) ** (2 * order))
    if hp:
        H *= 1 / np.sqrt(1 + (hp / f) ** (2 * order))
    if bp:
        bw = bp / q
        H *= 1 / np.sqrt(1 + ((f - bp ** 2 / f) / bw) ** 2)
    y = np.fft.irfft(X * H, n)[: len(x)]
    return y

def fade(x, a=0.003, b=0.02):
    x = x.copy()
    na, nb = min(len(x), int(a * SR)), min(len(x), int(b * SR))
    if na > 0:
        x[:na] *= np.linspace(0, 1, na)
    if nb > 0:
        x[-nb:] *= np.linspace(1, 0, nb) ** 2
    return x

def env_exp(n, t60):
    return np.exp(-6.9 * np.arange(n) / (t60 * SR))

def noise(dur):
    return rng.uniform(-1, 1, int(dur * SR))

def brown(dur):
    w = rng.normal(0, 1, int(dur * SR))
    b = np.cumsum(w)
    b = b - filt(b, lp=20)  # remove drift
    return b / (np.abs(b).max() + 1e-9)

def mix(*layers, length=None):
    """layers: arrays or (array, delay_seconds)"""
    items = []
    for L in layers:
        if L is None:
            continue
        if isinstance(L, tuple):
            items.append((L[0], int(L[1] * SR)))
        else:
            items.append((L, 0))
    n = max(len(a) + d for a, d in items) if length is None else int(length * SR)
    out = np.zeros(n)
    for a, d in items:
        m = min(len(a), n - d)
        if m > 0:
            out[d:d + m] += a[:m]
    return out

def sat(x, drive=2.0):
    return np.tanh(x * drive) / np.tanh(drive)

def norm(x, peak_db=-1.0):
    m = np.abs(x).max()
    return x if m == 0 else x / m * db(peak_db)

def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)

def level(x, target_rms_db, peak_cap_db=-1.0):
    """loudness-match by RMS of the loud part, but never above the peak cap"""
    if len(x) == 0:
        return x
    a = np.abs(x)
    k = int(0.05 * SR)
    win = np.convolve(x ** 2, np.ones(k) / k, mode="same") if len(x) > k else x ** 2
    loud = 10 * np.log10(np.percentile(win, 95) + 1e-12)
    y = x * db(target_rms_db - loud)
    m = np.abs(y).max()
    if m > db(peak_cap_db):
        y = y / m * db(peak_cap_db)
    return y

# ---------------------------------------------------------------- reverb: a small dark stone room
def _ir(t60, bright):
    n = int(t60 * SR)
    ir = rng.normal(0, 1, n) * env_exp(n, t60)
    ir = filt(ir, lp=bright, hp=120)
    ir[: int(0.008 * SR)] = 0  # pre-delay
    return ir / np.sqrt(np.sum(ir ** 2))

_IRS = {}
def verb(x, wet=0.18, t60=0.9, bright=3500):
    key = (t60, bright)
    if key not in _IRS:
        _IRS[key] = _ir(t60, bright)
    ir = _IRS[key]
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x) + len(ir)]
    dry = np.concatenate([x, np.zeros(len(ir))])
    out = dry + y * wet
    return trim_tail(out)

def trim_tail(x, floor_db=-60):
    thr = db(floor_db) * (np.abs(x).max() + 1e-12)
    nz = np.nonzero(np.abs(x) > thr)[0]
    if not len(nz):
        return x
    x = x[: nz[-1] + 1]
    return fade(x, 0.0, min(0.05, len(x) / SR / 4))

# ---------------------------------------------------------------- synth layers (organic: noise, physical models)
def whoosh(dur=0.35, f0=500, f1=1500, q=1.2, shape=2.0):
    """band-passed noise whose centre sweeps f0 -> f1 (overlap-add of Hann-windowed chunks: no block clicks)"""
    n = int(dur * SR)
    x = noise(dur + 0.05)
    N, hop = 1024, 256
    w = np.hanning(N)
    out = np.zeros(n + N)
    norm_ = np.zeros(n + N)
    for i in range(0, n, hop):
        k = i / max(1, n - 1)
        f = f0 * (f1 / f0) ** k
        seg = x[i:i + N]
        if len(seg) < N:
            seg = np.pad(seg, (0, N - len(seg)))
        y = filt(seg * w, bp=f, q=q)
        out[i:i + N] += y * w
        norm_[i:i + N] += w * w
    out = out[:n] / np.maximum(norm_[:n], 1e-3)
    t = np.linspace(0, 1, n)
    e = np.sin(np.pi * t ** (1 / shape)) ** 2
    return out * e / (np.abs(out * e).max() + 1e-9)

def thump(f=70, dur=0.3, drop=0.5, click=0.3):
    n = int(dur * SR)
    t = np.arange(n) / SR
    fr = f * (drop + (1 - drop) * np.exp(-t * 25))
    ph = 2 * np.pi * np.cumsum(fr) / SR
    x = np.sin(ph) * env_exp(n, dur)
    c = filt(noise(0.02), lp=1800) * env_exp(int(0.02 * SR), 0.02) * click
    return mix(x, c)

def rumble(dur=1.2, lp=160, attack=0.03):
    x = filt(brown(dur), lp=lp, hp=25)
    n = len(x)
    e = np.minimum(1, np.arange(n) / (attack * SR + 1)) * env_exp(n, dur)
    return x * e / (np.abs(x * e).max() + 1e-9)

def crackle(dur=0.8, density=60, hp=1500, decay=True):
    n = int(dur * SR)
    x = np.zeros(n)
    k = rng.poisson(density * dur)
    for _ in range(k):
        i = rng.integers(0, n)
        L = rng.integers(20, 200)
        burst = rng.normal(0, 1, L) * env_exp(L, L / SR) * rng.uniform(0.2, 1.0)
        x[i:i + L] += burst[: len(x[i:i + L])]
    x = filt(x, hp=hp)
    if decay:
        x *= env_exp(n, dur)
    return x / (np.abs(x).max() + 1e-9)

def fire_roar(dur=1.0, lp=900, attack=0.06):
    x = filt(brown(dur) * 0.6 + noise(dur) * 0.05, lp=lp, hp=60)
    n = len(x)
    mod = 1 + 0.35 * filt(rng.normal(0, 1, n), lp=8) * 30
    e = np.minimum(1, np.arange(n) / (attack * SR + 1)) * env_exp(n, dur)
    y = x * np.clip(mod, 0.2, 2) * e
    return y / (np.abs(y).max() + 1e-9)

def zap(dur=0.25, intensity=1.0, buzz=90):
    """electric arc: chopped noise bursts + an unsteady low buzz, saturated"""
    n = int(dur * SR)
    x = np.zeros(n)
    i = 0
    while i < n:
        L = int(rng.uniform(0.004, 0.03) * SR)
        if rng.random() < 0.75:
            x[i:i + L] += rng.normal(0, 1, len(x[i:i + L])) * rng.uniform(0.3, 1)
        i += L + int(rng.uniform(0, 0.012) * SR)
    x = filt(x, hp=900, lp=9000)
    t = np.arange(n) / SR
    fr = buzz * (1 + 0.3 * filt(rng.normal(0, 1, n), lp=30) * 20)
    b = np.sign(np.sin(2 * np.pi * np.cumsum(fr) / SR)) * 0.25
    b = filt(b, lp=2500)
    y = sat((x + b * intensity) * env_exp(n, dur * 1.3), 2.5)
    return fade(y / (np.abs(y).max() + 1e-9), 0.001, 0.02)

def thunder(dur=1.6, crack=True):
    """crack up front, then a long low roll with a few swells"""
    r = rumble(dur, lp=180, attack=0.04)
    sw = 1 + 0.6 * np.clip(filt(rng.normal(0, 1, len(r)), lp=3) * 60, -1, 1)
    r = r * sw / (np.abs(r * sw).max() + 1e-9)
    c = zap(0.09, 1.2) * 0.45 if crack else None
    m = filt(noise(0.5) * env_exp(int(0.5 * SR), 0.5), lp=700) * 0.6
    return mix(r, c, (m, 0.02))

def pluck(f=110, dur=0.6, bright=0.5, damp=0.996):
    """Karplus-Strong string: a bow twang"""
    N = int(SR / f)
    buf = rng.uniform(-1, 1, N)
    buf = filt(np.tile(buf, 4), lp=2000 + 8000 * bright)[:N]
    n = int(dur * SR)
    out = np.zeros(n)
    for i in range(n):
        v = buf[i % N]
        out[i] = v
        buf[i % N] = damp * 0.5 * (v + buf[(i + 1) % N])
    return fade(out / (np.abs(out).max() + 1e-9), 0.0005, 0.05)

def bell(f=220, dur=2.0, bright=1.0):
    """Risset-style inharmonic bell (a cast bell, not a beep)"""
    parts = [(0.56, 1, 1.0), (0.56 * 1.002, 0.67, 0.9), (0.92, 1, 0.65), (0.92 * 1.003, 1.8, 0.55), (1.19, 2.67, 0.325), (1.7, 1.67, 0.35),
             (2.0, 1.46, 0.25), (2.74, 1.33, 0.2), (3.0, 1.33, 0.15), (3.76, 1, 0.1), (4.07, 1.33, 0.075)]
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for r, a, d in parts:
        fr = f * r
        if fr > 12000:
            continue
        out += a * (bright if r > 1.5 else 1) * np.sin(2 * np.pi * fr * t + rng.uniform(0, 6.28)) * env_exp(n, dur * d)
    strike = filt(noise(0.01), hp=2000) * 0.3
    return mix(out / (np.abs(out).max() + 1e-9), strike)

def horn(f=110, dur=1.0, attack=0.12, bright=1800, vib=4.5):
    """war horn: band-limited brassy harmonics, slow swell, slight pitch scoop + vibrato"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    scoop = 1 - 0.06 * np.exp(-t * 12)
    fr = f * scoop * (1 + 0.006 * np.sin(2 * np.pi * vib * t))
    ph = 2 * np.pi * np.cumsum(fr) / SR
    x = np.zeros(n)
    for h in range(1, 18):
        if f * h > 9000:
            break
        x += np.sin(h * ph) / h ** 0.9
    x = filt(sat(x * 1.5, 1.8), lp=bright)
    x += filt(noise(dur), bp=f * 3, q=2) * 0.05
    e = np.minimum(1, t / attack) * np.minimum(1, (dur - t) / 0.25)
    y = x * np.clip(e, 0, 1)
    return y / (np.abs(y).max() + 1e-9)

def drone(f=55, dur=1.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * f * k * (1 + d) * t) / k for k, d in ((1, 0), (1, 0.004), (2, -0.003), (3, 0.002)))
    x = filt(x, lp=600)
    e = np.minimum(1, t / 0.2) * env_exp(n, dur)
    return x * e / (np.abs(x * e).max() + 1e-9)

def sprinkle(fn, count, span, gain_jit=6):
    """scatter several short sounds over `span` seconds (hail, ice tinkles, coins)"""
    layers = []
    for _ in range(count):
        layers.append((fn() * db(-rng.uniform(0, gain_jit)), rng.uniform(0, span)))
    return mix(*layers)

def silence(d):
    return np.zeros(int(d * SR))

def write_wav(path, x):
    x16 = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", path], input=x16.tobytes(), check=True)
