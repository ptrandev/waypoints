# The demo video

This folder holds the source of the demo video in the main [README](../README.md). One command
opens the app on the Lisbon demo, takes the pictures, makes the voice and the music, and writes the MP4.

## Build it

You need a Mac with Apple silicon, because the voice model runs only there. The text uses the Mac system
font. Install these first:

- Node 22 or later, and Python 3.9 or later
- Google Chrome
- [uv](https://docs.astral.sh/uv/) and FFmpeg: `brew install uv ffmpeg`

Then run these commands from the top of the repo:

```bash
npm ci --prefix web
npm ci --prefix video
npm run build --prefix video
```

The video is `video/build/waypoints-demo.mp4`. It is 86 seconds long.

The build took 2 minutes and 11 seconds on an M1 Max. The first build also downloads the voice model, about 330 MB,
and the Python packages. You need a connection each time, because the map pictures come from OpenStreetMap.

The build never reads your own trips. It copies `demo/` to `video/build/trip-data/` and opens that copy.

## What each file does

| File | What it does |
| --- | --- |
| [script.md](script.md) | The words of the voice and the title of each scene |
| `sound.py` | Speaks the script, and makes the music and `timeline.json` |
| `timeline.json` | When each scene and caption starts. Every build writes it again |
| `shots.js` | Clicks through the app and takes the pictures |
| `states/` | The Friday schedule `before` and `after` the chat adds the tart shop |
| `promo.html` | Draws the video at any second, from the pictures and the timeline |
| `render.js` | Saves each frame of `promo.html` |
| `build.sh` | Runs the steps in order, then joins the frames and the sound |

`states/before.json` is a copy of the schedule in the demo. If you change the demo schedule, change both states too.

## Change a line

1. Edit the line in `script.md`.
2. Run the build. The pictures and captions move to match the new voice.
3. If you add or remove a line, correct the numbers that point at it. In `promo.html`, `L[2]` is the start
   of the third line in that scene. In `sound.py`, `L(5, 2)` is the start of the third line in scene 5.
4. Play the video with sound.

## Change a scene

1. Find the scene in `promo.html`. A comment with its number starts each one.
2. If the scene needs another app picture, add it in `shots.js`, then run `npm run shots`.
3. Look at a few moments without a full build: `npm run sheet -- 26 33 35`. It writes `build/sheet.png`.
4. Run the build.

Run the `npm run` commands in this list from the `video/` folder. If the app looks different, run the build
again. `shots.js` finds each button by its name, and it stops when a name changed.
