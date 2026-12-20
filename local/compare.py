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


def three_way(ff, before, four, eight, dest):
    # One header above all three columns. Keep the title outside the picture.
    import tempfile
    dest.mkdir(parents=True, exist_ok=True)
    labels = ["M3", "M3.5   /   4 steps", "M3.5   /   8 steps"]
    header = Image.new("RGB", (1620, 72), "#121526")
    draw = ImageDraw.Draw(header)
    font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 30)
    args = [ff, "-v", "error", "-y"]
    scores = {}
    graph = []
    for i, (label, path) in enumerate(zip(labels, [before, four, eight])):
        draw.text((270+i*540, 36), label, anchor="mm", fill="#edecff", font=font)
        args.extend(["-i", str(path)])
        graph.append(f"[{i}:v]scale=540:960,setsar=1[c{i}]")
        scores[label] = stats(decode(ff, path, 72, 128, 4))
    graph.extend(["[c0][c1][c2]hstack=inputs=3,pad=1620:1032:0:72[body]",
                  "[body][3:v]overlay=0:0:repeatlast=1[v]"])
    with tempfile.TemporaryDirectory() as temp:
        title = str(Path(temp)/"header.png")
        header.save(title)
        subprocess.run(args+["-i", title, "-filter_complex", ";".join(graph),
                        "-map", "[v]", "-map", "1:a", "-c:a", "copy", "-c:v", "libx264",
                        "-crf", "17", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                        "-movflags", "+faststart", str(dest/"three-way.mp4")], check=True)
    (dest/"three-way.json").write_text(json.dumps(scores, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    ff = subprocess.check_output(["node","-p","require('@ffmpeg-installer/ffmpeg').path"],
                                 text=True).strip()
    if len(sys.argv) not in (4, 5):
        raise SystemExit("用法: npm run compare -- 原片 四步版 [八步版] 输出目录")
    render = three_way if len(sys.argv) == 5 else compare
    render(ff, *map(Path, sys.argv[1:]))
