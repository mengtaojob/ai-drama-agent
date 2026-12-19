import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import {
  writeFileSync,
  mkdtempSync,
  renameSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import ff from "@ffmpeg-installer/ffmpeg";
import probe from "@ffprobe-installer/ffprobe";
import { createCanvas } from "@napi-rs/canvas";
import { validate, vtt } from "./plan.ts";
import { sound } from "./audio.ts";
import { draw } from "./art.ts";
import assert from "node:assert/strict";

import { preview } from "./preview.ts";
import { screenplay } from "./director.ts";
import { storySchema } from "./writer.ts";
export async function render(raw: string, dir: string, index?: number) {
  if (index !== undefined)
    assert(Number.isInteger(index) && index >= 0 && index < 5);
  const start = (index ?? 0) * 144,
    count = index === undefined ? 720 : 144,
    seconds = count / 24;
  const p = validate(JSON.parse(raw));
  const art = p.bible.story ? preview(p) : null;
  const tmp = mkdtempSync(".work-");
  const file = tmp + "/episode.mp4";
  async function encode() {
    const strip = createCanvas(1080, 384);
    const child = spawn(
      ff.path,
      [
        "-v",
        "error",
        "-f",
        "rawvideo",
        "-pixel_format",
        "rgba",
        "-video_size",
        "720x1280",
        "-framerate",
        "24",
        "-i",
        "pipe:0",
        "-f",
        "s16le",
        "-ar",
        "48000",
        "-ac",
        "1",
        "-i",
        tmp + "/mix.pcm",
        "-c:v",
        "libx264",
        "-crf",
        "17",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-movflags",
        "+faststart",
        file,
      ],
      { stdio: ["pipe", "ignore", "inherit"] },
    );
    const end = once(child, "close");
    try {
      for (let f = start; f < start + count; f++) {
        const frame = art ? art.frame(f) : draw(p, f);
        if ([72, 216, 350, 492, 648].includes(f))
          strip
            .getContext("2d")
            .drawImage(frame, Math.floor(f / 144) * 216, 0, 216, 384);
        if (!child.stdin.write(Buffer.from(frame.data())))
          await once(child.stdin, "drain");
      }
      child.stdin.end();
      assert.equal((await end)[0], 0, "编码失败");
      writeFileSync(tmp + "/shots.png", strip.toBuffer("image/png"));
    } finally {
      if (child.exitCode === null) child.kill();
    }
  }
  function check() {
    const streams = JSON.parse(
      execFileSync(
        probe.path,
        ["-v", "error", "-count_frames", "-show_streams", "-of", "json", file],
        { encoding: "utf8" },
      ),
    ).streams;
    const [v, a] = streams;
    assert.deepEqual(
      [
        v.codec_name,
        v.width,
        v.height,
        v.pix_fmt,
        v.avg_frame_rate,
        +v.nb_read_frames,
        a.codec_name,
        +a.sample_rate,
      ],
      ["h264", 720, 1280, "yuv420p", "24/1", count, "aac", 48000],
    );
    assert(+v.duration === seconds && Math.abs(+a.duration - seconds) <= 0.1);
    const pcm = execFileSync(
      ff.path,
      [
        "-v",
        "error",
        "-xerror",
        "-i",
        file,
        "-map",
        "0:v",
        "-f",
        "null",
        "-",
        "-map",
        "0:a",
        "-f",
        "s16le",
        "pipe:1",
      ],
      { maxBuffer: 4000000 },
    );
    assert(pcm.length >= 48000 * (seconds - 0.1) * 2);
    const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
    const rms =
      Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) /
      32768;
    assert(rms > 0.001);
    const result = {
      mode: art ? "preview" : "fixture",
      video: v.codec_name,
      frames: +v.nb_read_frames,
      fps: v.avg_frame_rate,
      width: v.width,
      height: v.height,
      duration: +v.duration,
      audio: a.codec_name,
      rate: +a.sample_rate,
      audioDuration: +a.duration,
      rms,
      decoded: true,
    };
    console.log(result);
    writeFileSync(tmp + "/qc.json", JSON.stringify(result, null, 2));
  }
  try {
    sound(p, tmp, index);
    await encode();
    check();
    if (index !== undefined) {
      mkdirSync(dir, { recursive: true });
      renameSync(tmp + "/episode.mp4", dir + "/clip-" + index + ".mp4");
      return;
    }
    writeFileSync(tmp + "/captions.vtt", vtt(p));
    writeFileSync(tmp + "/plan.json", raw);
    writeFileSync(
      tmp + "/script.md",
      art
        ? screenplay(p)
        : "# " +
            p.title +
            "\n\n" +
            p.prompt +
            "\n\n" +
            p.shots
              .map(
                (s) =>
                  "## " +
                  s.id +
                  " " +
                  s.beat +
                  "\n\n" +
                  s.camera +
                  " · " +
                  s.action +
                  "\n\n" +
                  (s.line?.text || "") +
                  "【" +
                  s.sfx +
                  "】",
              )
              .join("\n\n"),
    );
    mkdirSync(dir, { recursive: true });
    if (art) {
      const { hero, scene } = storySchema.parse(p.bible.story);
      writeFileSync(
        tmp + "/bible.json",
        JSON.stringify({ hero, scene }, null, 2),
      );
      writeFileSync(tmp + "/lead.png", art.lead.toBuffer("image/png"));
      writeFileSync(tmp + "/stage.png", art.bg.toBuffer("image/png"));
    }
    for (const name of [
      ...(art ? ["lead.png", "stage.png", "bible.json"] : []),
      "qc.json",
      "script.md",
      "captions.vtt",
      "plan.json",
      "shots.png",
      "episode.mp4",
    ])
      renameSync(tmp + "/" + name, dir + "/" + name);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
