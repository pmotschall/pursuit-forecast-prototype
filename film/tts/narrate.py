# -*- coding: utf-8 -*-
"""Generate the voiceover, entirely on this machine.

Piper runs locally, so the script never leaves the laptop. That matters here:
the captions are employer work product, and a hosted text-to-speech service
would be publishing them to a third party to save an afternoon.

The timing of the film is derived from the finished audio, not guessed from
word counts, so the caption on screen and the voice reading it cannot drift.
"""
import json, io, os, re, subprocess, sys, wave

HERE = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.dirname(HERE)
VOICE = sys.argv[1] if len(sys.argv) > 1 else 'en_GB-cori-high'
CLIPS = os.path.join(HERE, 'clips')
os.makedirs(CLIPS, exist_ok=True)

LEAD, TAIL, MIN_HOLD = 0.35, 1.05, 4.0          # seconds

def spoken(t):
    """What the voice should say, from what the screen shows.

    An em dash read literally becomes a gap with no breath in it; a comma gives
    the clause the pause it was written to have. Curly quotes are silent on the
    page and noise in a phoneme stream."""
    t = t.replace(u'—', u',').replace(u'–', u',')
    t = t.replace(u'’', u"'").replace(u'‘', u"'")
    t = t.replace(u'“', u'').replace(u'”', u'')
    t = re.sub(r'\s*,\s*,\s*', ', ', t)          # ", ," from a dash beside a comma
    t = re.sub(r'\s+', ' ', t).strip()
    return t

def wav_seconds(p):
    with wave.open(p, 'rb') as w:
        return w.getnframes() / float(w.getframerate())

shots = json.load(io.open(os.path.join(HERE, 'shotdata.json'), encoding='utf-8'))
piper = os.path.join(HERE, 'venv', 'bin', 'piper')

print('voice: %s   shots: %d' % (VOICE, len(shots)))
timing, params = [], None
for i, s in enumerate(shots):
    out = os.path.join(CLIPS, 'c%02d.wav' % i)
    text = spoken(s['c'])
    if not os.path.exists(out):
        subprocess.run([piper, '-m', VOICE, '--data-dir', os.path.join(HERE, 'voices'),
                        '-f', out], input=text.encode('utf-8'), check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with wave.open(out, 'rb') as w:
        p = (w.getnchannels(), w.getsampwidth(), w.getframerate())
        if params is None: params = p
        elif params != p: raise SystemExit('clip %d has different wav parameters: %r vs %r' % (i, p, params))
    clip = wav_seconds(out)
    hold = max(MIN_HOLD, LEAD + clip + TAIL)
    timing.append({'i': i, 'clip': round(clip, 3), 'lead': LEAD,
                   'tail': round(hold - LEAD - clip, 3), 'hold': round(hold, 3)})
    print('  %2d  %5.2fs speech  ->  %5.2fs hold   %s' % (i, clip, hold, text[:52]))

# ---- one continuous track, so the page can seek it and the video can mux it
nch, sw, fr = params
silence = lambda sec: b'\x00' * int(round(sec * fr)) * nch * sw
track = os.path.join(HERE, 'voiceover.wav')
with wave.open(track, 'wb') as out:
    out.setnchannels(nch); out.setsampwidth(sw); out.setframerate(fr)
    at = 0.0
    for t in timing:
        t['start'] = round(at, 3)                 # where this shot begins in the track
        out.writeframes(silence(t['lead']))
        with wave.open(os.path.join(CLIPS, 'c%02d.wav' % t['i']), 'rb') as w:
            out.writeframes(w.readframes(w.getnframes()))
        out.writeframes(silence(t['tail']))
        at += t['hold']

total = sum(t['hold'] for t in timing)
drift = abs(wav_seconds(track) - total)
print('\ntrack: %.2fs over %d shots   (drift vs the sum of holds: %.3fs)' % (wav_seconds(track), len(timing), drift))
if drift > 0.08:
    raise SystemExit('ERROR: the audio track and the frame timings disagree')

json.dump({'voice': VOICE, 'rate': fr, 'total': round(total, 3), 'shots': timing},
          io.open(os.path.join(HERE, 'timing.json'), 'w', encoding='utf-8'), indent=1)
print('wrote voiceover.wav and timing.json')
