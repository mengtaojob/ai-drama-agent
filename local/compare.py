"""Compare two rendered episodes at the same timestamps, excluding subtitles."""
from pathlib import Path
import json
import subprocess
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from quality import inspect_clip


def decode(ff, path, width, height, fps):
    data = subprocess.check_output([ff, "-v", "error", "-i", str(path), "-an",
        "-vf", f"fps={fps},scale={width}:{height}", "-pix_fmt", "rgb24",
        "-f", "rawvideo", "-"])
    return np.frombuffer(data, dtype=np.uint8).reshape(5, 6*fps, height, width, 3)


def stats(shots):
    reports = []
    for shot in shots:
        frames = [Image.fromarray(f[:108]) for f in shot]
        reports.append(inspect_clip(frames))
    # Background proxy: top quarter excludes the subtitle area, first four shots only.
    sea = shots[:4, :, :32].mean((1, 2, 3))
    return dict(shots=reports, backgroundSpread=round(float(sea.std(0).mean()), 2),
                **{key: round(float(np.mean([r[key] for r in reports])), 2)
                   for key in ["motion", "peakChange", "flicker"]})


def compare(ff, before, after, dest):
    dest.mkdir(parents=True, exist_ok=True)
    scores = {}
    sheet = Image.new("RGB", (1080, 880), "#111522")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 24)
    for i, (name, movie) in enumerate([("M3",before),("M3.5",after)]):
        scores[name] = stats(decode(ff, movie, 72, 128, 4))
        draw.text((16,i*440+10), name, fill="#eceefc", font=font)
        for j,shot in enumerate(decode(ff, movie, 216, 384, 1)):
            sheet.paste(Image.fromarray(shot[2]), (216*j,i*440+48))
    sheet.save(dest/"comparison.png")
    (dest/"scores.json").write_text(json.dumps(scores, ensure_ascii=False, indent=2))
    subprocess.run([ff,"-v","error","-y","-i",str(before),"-i",str(after),
                    "-filter_complex","[0:v][1:v]hstack=inputs=2[v]",
                    "-map","[v]","-map","1:a","-c:v","libx264","-preset","veryfast",
                    "-crf","17","-pix_fmt","yuv420p","-c:a","copy","-movflags","+faststart",
                    str(dest/"side-by-side.mp4")], check=True)


if __name__ == "__main__":
    ff = subprocess.check_output(["node","-p","require('@ffmpeg-installer/ffmpeg').path"],
                                 text=True).strip()
    compare(ff, Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
