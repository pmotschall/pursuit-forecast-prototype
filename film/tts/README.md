# The narration

The voice on the film is generated **on this machine**. Piper runs locally, which
is the whole point: the captions are the firm's work product, and a hosted
text-to-speech service would mean publishing them to a third party to save an
afternoon.

```bash
./get-voices.sh                                  # ~85 MB, one voice
python3 -m venv venv && ./venv/bin/pip install piper-tts
./venv/bin/python narrate.py                     # writes the track + timing.json
```

The voice is **en_GB-cori-high**, chosen because the captions use British
spelling throughout. Three alternates come down with `./get-voices.sh --all`
(`en_GB-jenny_dioco-medium`, `en_US-amy-medium`, `en_US-lessac-high`) and swap in
with one argument: `narrate.py en_GB-jenny_dioco-medium`. **Delete `clips/`
first** or it will happily reuse the old voice's clips and you will get a film
narrated by two people.

## Why the timing lives here and not in the page

The film's shot durations are **measured from the finished audio**, not guessed
from word counts. Each hold is a 0.35 s lead-in, the recorded line, and a tail.
`narrate.py` writes `timing.json` and asserts the concatenated track matches the
sum of the holds to within 80 ms — if it does not, it refuses to write anything
rather than ship a film whose captions and voice have drifted apart.

That assertion is the useful part. The failure it prevents is a voice that sounds
like it is describing the previous slide, which is both the most likely thing to
go wrong and the hardest to notice while you are the one who wrote the script.

| File | |
|---|---|
| `narrate.py` | Generates the clips, concatenates the track, writes `timing.json`. |
| `shotdata.json` | The captions, one per shot. The source of what is spoken. |
| `timing.json` | Where each shot starts in the track. Read by the film page. |
| `get-voices.sh` | Fetches the models from `rhasspy/piper-voices`. |
| `voices/`, `venv/`, `clips/`, `voiceover.wav`, `out/` | Not in the repository. All regenerable by the three commands above. |
