#!/usr/bin/env bash
# Turns one GIF into the three files the Screenshots page uses: a WebM (VP9), an MP4 (H.264) and
# the first frame as a WebP poster, none with a sound track.
#
#   tools/make_clips.sh INPUT.gif OUTPUT_BASE [FPS [VP9_CRF [X264_CRF]]]
#
# writes OUTPUT_BASE.webm, OUTPUT_BASE.mp4 and OUTPUT_BASE-poster.webp, prints each file's size and
# duration, and fails when a video is not as long as the GIF to within 0.1 s. The picture is cut by
# one pixel where its size is odd, never scaled. It runs ffmpeg under nice, with two threads, so
# the machine stays usable.
#
# The frame rate is constant, so that a long hold (the terminal GIF keeps its last frame for four
# seconds) is a run of repeated frames, and the clip ends when the GIF does.

set -euo pipefail

if [ "$#" -lt 2 ] || [ "$#" -gt 5 ]; then
  echo "Usage: tools/make_clips.sh INPUT.gif OUTPUT_BASE [FPS [VP9_CRF [X264_CRF]]]" >&2
  exit 2
fi

input=$1
base=$2
fps=${3:-12}
vp9_crf=${4:-34}
x264_crf=${5:-28}
tolerance=0.1

mkdir -p "$(dirname "$base")"

duration_of() {
  ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"
}

gif_seconds=$(duration_of "$input")

# The GIF's frames come at their own times and are put on the constant rate by fps, which holds the
# last one until the GIF's end. The even size is a crop, so that no text is scaled.
filter="fps=${fps},crop=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p"
common=(nice -n 19 ffmpeg -y -loglevel error -filter_threads 1 -i "$input" -vf "$filter" -an -threads 2)

"${common[@]}" -c:v libvpx-vp9 -crf "$vp9_crf" -b:v 0 -row-mt 1 -cpu-used 1 -g 240 "${base}.webm"
"${common[@]}" -c:v libx264 -preset slow -crf "$x264_crf" -movflags +faststart "${base}.mp4"
nice -n 19 ffmpeg -y -loglevel error -threads 2 -i "$input" -vf "crop=trunc(iw/2)*2:trunc(ih/2)*2" -frames:v 1 -c:v libwebp -quality 80 "${base}-poster.webp"

failed=0
echo "$(basename "$input"): ${gif_seconds} s"
for file in "${base}.webm" "${base}.mp4"; do
  seconds=$(duration_of "$file")
  audio=$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$file")
  size=$(stat -c %s "$file")
  printf '  %-40s %9s bytes  %s s\n' "$file" "$size" "$seconds"
  if ! awk -v a="$seconds" -v b="$gif_seconds" -v t="$tolerance" 'BEGIN { d = a - b; if (d < 0) d = -d; exit !(d <= t) }'; then
    echo "  $file is ${seconds} s, the GIF ${gif_seconds} s: more than ${tolerance} s apart" >&2
    failed=1
  fi
  if [ -n "$audio" ]; then
    echo "  $file has a sound track" >&2
    failed=1
  fi
done
printf '  %-40s %9s bytes\n' "${base}-poster.webp" "$(stat -c %s "${base}-poster.webp")"

exit "$failed"
