"""Fabrique src/assets/pieces.wav : treize pièces d'échecs posées, bout à bout (0,16 s chacune), neuf coups puis quatre prises.
Usage : python3 scripts/sons.py <dossier>   (coups dans <dossier>/coup-*.wav, prises dans <dossier>/prise-*.wav, ffmpeg et numpy requis)

Sources : « Chess Pieces Move (Far) » https://freesound.org/s/733932/ et « Chess Pieces Move (Close) » https://freesound.org/s/733927/,
par JJTaynos, CC0 1.0. Chaque prise de son est coupée, ramenée au même timbre (le corps entre 400 et 1000 Hz, presque pas d'aigus),
adoucie à l'attaque et éteinte en une trentaine de millisecondes.
"""
import glob, subprocess, sys, wave
import numpy as np

SR, SLOT = 22050, .16
BANDS = [100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000]
TIMBRE = np.array([-24., -30, -13, 0, 0, -9, -26, -36, -56, -70])   # dB par bande
MID = np.array([np.sqrt(a * b) for a, b in zip(BANDS, BANDS[1:])])

def read(f):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4').astype(float)
def cut(d, ms):
    a = np.abs(d); on = max(0, int(np.argmax(a > a.max() * .07)) - 30); n = int(ms * SR / 1000); x = d[on:on + n]; return np.pad(x, (0, n - len(x)))
def bands(x):
    s = np.abs(np.fft.rfft(x)) ** 2; q = np.fft.rfftfreq(len(x), 1 / SR); return np.array([10 * np.log10(s[(q >= a) & (q < b)].sum() + 1e-12) for a, b in zip(BANDS, BANDS[1:])])
def tone(x, keep):
    """Rapproche du timbre voulu, sans tout effacer : `keep` (0 à 1) laisse à chaque prise de son un peu de son caractère."""
    q = np.fft.rfftfreq(len(x), 1 / SR)
    for _ in range(3):
        d = TIMBRE - bands(x); d -= np.average(d, weights=10 ** (TIMBRE / 20)); d = np.clip(d * (1 - keep), -14, 14)
        x = np.fft.irfft(np.fft.rfft(x) * 10 ** (np.interp(np.log(np.maximum(q, 20)), np.log(MID), d) / 20), len(x))
    return x
def loud(x):
    q = np.fft.rfftfreq(len(x), 1 / SR); y = np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (300 / np.maximum(q, 1)) ** 4), len(x)); n = int(.03 * SR)
    return max(np.sqrt((y[i:i + n] ** 2).mean()) for i in range(0, len(y) - n, 50))
def soft(x, attack, tail, level):
    k = int(np.argmax(np.abs(x))); x = x * np.exp(-np.maximum(0, np.arange(len(x)) - k) / SR * 1000 / tail)
    n = int(attack * SR / 1000); x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2; m = int(.02 * SR); x = x[:int((SLOT - .005) * SR)]; x[-m:] *= np.linspace(1, 0, m)
    return np.pad(x * level / loud(x), (0, int(SLOT * SR) - len(x)))

if __name__ == '__main__':
    d = sys.argv[1]; coups, prises = sorted(glob.glob(d + '/coup-*.wav')), sorted(glob.glob(d + '/prise-*.wav'))
    out = np.concatenate([soft(tone(cut(read(f), 300), .15), 4, 22, .1) for f in coups] + [soft(tone(cut(read(f), 300), .35), 3, 30, .12) for f in prises])
    print(len(coups), len(prises), 'crête', round(np.abs(out).max(), 2))
    with wave.open('src/assets/pieces.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes())
