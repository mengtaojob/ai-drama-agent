import { execFileSync } from "node:child_process";
import ff from "@ffmpeg-installer/ffmpeg";
import probe from "@ffprobe-installer/ffprobe";
import { writeFileSync, copyFileSync } from "node:fs";
import { sound } from "./audio.ts";
import { timeline } from "./projects.ts";
import { type Project, current, slot } from "./ai-assets.ts";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { vtt } from "./plan.ts";

// All paths used by the filter graph are controlled, relative to the job folder.
export function encodeFrames(dir: string) {
  execFileSync(
    ff.path,
    [
      "-v",
      "error",
      "-y",
      "-framerate",
      "4",
      "-i",
      "%03d.png",
      "-vf",
      "format=yuv420p,tpad=stop_mode=clone:stop_duration=1,minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir,scale=720:1280:flags=lanczos",
      "-frames:v",
      "144",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "17",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "motion.mp4",
    ],
    { cwd: dir, timeout: 180000 },
  );
  verifyMedia(dir + "/motion.mp4", 6, false);
}
export function verifyMedia(path: string, seconds: number, withAudio: boolean) {
  const { streams } = JSON.parse(
    execFileSync(
      probe.path,
      ["-v", "error", "-count_frames", "-show_streams", "-of", "json", path],
      { encoding: "utf8" },
    ),
  );
  const [v, a] = streams;
  if (
    v.width !== 720 ||
    v.height !== 1280 ||
    v.codec_name !== "h264" ||
    v.avg_frame_rate !== "24/1" ||
    Number(v.nb_read_frames) !== seconds * 24 ||
    Math.abs(v.duration - seconds) > 0.05
  )
    throw Error("视频帧数或规格不符");
  if (
    withAudio &&
    (a?.codec_name !== "aac" ||
      Number(a.sample_rate) !== 48000 ||
      Math.abs(a.duration - seconds) > 0.1)
  )
    throw Error("音轨规格或时长不符");
  execFileSync(ff.path, [
    "-v",
    "error",
    "-xerror",
    "-i",
    path,
    "-f",
    "null",
    "-",
  ]);
}
export function assemble(p: Project, dir: string) {
  const plan = timeline(p);
  const sources = plan.shots.map((_, i) => {
    const clip = current(p, i).video;
    if (!clip) throw Error("缺少 AI 视频，请先生成第 " + (i + 1) + " 镜");
    copyFileSync(
      slot(p, i) + "/" + clip.id + "/motion.mp4",
      dir + "/" + i + ".mp4",
    );
    return clip;
  });
  writeFileSync(
    dir + "/clips.txt",
    sources.map((_, i) => "file " + i + ".mp4").join("\n"),
  );
  sound(plan, dir);
  writeFileSync(dir + "/captions.vtt", vtt(plan).replace(/[{}\\]/g, ""));
  if (
    !GlobalFonts.registerFromPath(
      "/System/Library/Fonts/STHeiti Medium.ttc",
      "M3Han",
    )
  )
    throw Error("未找到本地中文字体");
  const layers: string[] = [],
    inputs: string[] = [];
  for (const shot of plan.shots) {
    const l = shot.line;
    if (!l) continue;
    const png = createCanvas(720, 96),
      c = png.getContext("2d");
    c.font = "bold 39px M3Han";
    c.textAlign = "center";
    c.lineJoin = "round";
    c.lineWidth = 6;
    c.strokeStyle = "#101424df";
    c.fillStyle = "#fff";
    c.strokeText(l.text, 360, 60, 648);
    c.fillText(l.text, 360, 60, 648);
    const n = layers.length;
    const name = "caption-" + n + ".png";
    writeFileSync(dir + "/" + name, png.toBuffer("image/png"));
    inputs.push("-i", name);
    layers.push(
      (n ? "[v" + n + "]" : "[0:v]") +
        "[" +
        (n + 2) +
        ":v]overlay=0:1072:enable='between(n," +
        l.at +
        "," +
        (l.until - 1) +
        ")'[v" +
        (n + 1) +
        "]",
    );
  }
  execFileSync(
    ff.path,
    [
      "-v",
      "error",
      "-y",
      "-f",
      "concat",
      "-safe",
      "1",
      "-i",
      "clips.txt",
      "-f",
      "s16le",
      "-ar",
      "48000",
      "-ac",
      "1",
      "-i",
      "mix.pcm",
      ...inputs,
      ...(layers.length
        ? [
            "-filter_complex",
            layers.join(";"),
            "-map",
            "[v" + layers.length + "]",
            "-map",
            "1:a",
          ]
        : []),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "18",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      "episode.mp4",
    ],
    { cwd: dir, timeout: 180000 },
  );
  verifyMedia(dir + "/episode.mp4", 30, true);
  writeFileSync(
    dir + "/manifest.json",
    JSON.stringify({ revision: p.revision, sources, plan }, null, 2),
  );
}
