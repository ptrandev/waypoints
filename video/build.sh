#!/bin/sh
# Makes build/waypoints-demo.mp4 from the demo trip: app pictures and sound, then frames, then the video.
set -e
cd "$(dirname "$0")"
mkdir -p build

node shots.js & shots=$!
uv run --quiet --script sound.py & sound=$!
# Wait for both, so that a failure of one does not leave the other running.
failed=0
wait $shots || failed=1
wait $sound || failed=1
[ $failed = 0 ] || exit 1

node render.js

# Set the loudness to -16 LUFS, a common level for web video.
gain=$(ffmpeg -hide_banner -i build/mix.wav -af ebur128 -f null - 2>&1 | awk '/I:/{i=$2} END{print -16-i}')
ffmpeg -v error -y -framerate 30 -i build/frames/%05d.jpg -i build/mix.wav \
  -af "volume=${gain}dB,aresample=48000,alimiter=limit=0.84:level=false" \
  -c:v libx264 -preset slow -crf 27 -tune animation -threads 5 -pix_fmt yuv420p \
  -c:a aac -b:a 128k -shortest -map_metadata -1 -movflags +faststart build/waypoints-demo.mp4
echo "video/build/waypoints-demo.mp4: $(ffprobe -v error -show_entries format=duration -of csv=p=0 build/waypoints-demo.mp4) seconds"
