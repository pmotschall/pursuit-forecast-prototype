# replacing-salesforce.mp4

1920x1080, 25 fps, H.264 + silent AAC, 8:33, 6.8 MB.
Plays in QuickTime, VLC, Teams, PowerPoint (Insert > Video > This Device) and
any browser. The silent audio track is there on purpose: some PowerPoint and
Teams import paths reject a video-only MP4.

## How it was made, and why it cannot drift from the page

The video is rendered *from the film itself*, not rebuilt alongside it. The film
exposes `window.__film.shot(scene, line)` and `msFor(scene, line)`, and the
renderer asks the film how long to hold each frame. One script, one set of
figures, one set of drawings. Edit `../index.html` and re-run; the video follows.

```bash
# 1. frames  (headless Chrome over the DevTools protocol; needs the `ws` module)
NODE_PATH=../../../node_modules node render-frames.js      # -> 84 PNGs + frames.json

# 2. the concat list, durations straight from the film
python3 - <<'PY'
import json, io
fr = json.load(open('frames/frames.json'))
L = []
for f in fr:
    L += ["file '%s'" % f['file'], "duration %.3f" % (f['ms']/1000.0)]
L.append("file '%s'" % fr[-1]['file'])   # the demuxer needs the tail repeated
io.open('frames/list.txt','w').write('\n'.join(L)+'\n')
PY

# 3. encode
ffmpeg -y -f concat -safe 0 -i frames/list.txt \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 \
  -vf "fps=25,format=yuv420p" -c:v libx264 -preset slow -crf 20 \
  -c:a aac -b:a 64k -shortest -movflags +faststart replacing-salesforce.mp4
```

## Two things that cost time

- `-fps_mode vfr` and `-r 25` together are rejected as contradictory. Use
  `-vf "fps=25,..."` and drop both.
- `Emulation.setDeviceMetricsOverride` must be sent *before* `Page.navigate`,
  and fonts need ~2.5s after it or the first frames render in fallback type.

Chrome is launched `--headless=new --disable-gpu --use-gl=swiftshader`. This
machine must never be asked to put Chrome on the discrete GPU.

## No voiceover

The narration is on screen, not spoken. Generating speech means sending the
script to a hosted TTS service, which is firm work product leaving the machine.
Ask first.
