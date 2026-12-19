import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { storySchema } from "./writer.ts";
import type { Plan } from "./plan.ts";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
const rate = 48000,
  tau = 2 * Math.PI;
export function sound(p: Plan, tmp: string, index?: number) {
  const mix = new Float32Array(rate * 30);
  let seed = 268;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  const sine = (hz: number, t: number) => Math.sin(hz * tau * t);
  function fx(start: number, len: number, fn: (t: number) => number) {
    for (let i = 0; i < len * rate && start * rate + i < mix.length; i++) {
      const t = i / rate;
      mix[Math.round(start * rate) + i] +=
        fn(t) * Math.min(1, t * 100, (len - t) * 40);
    }
  }
  const sec = (i: number) => p.shots[i].frames[0] / 24;
  if (p.bible.story) {
    const story = storySchema.parse(p.bible.story);
    const root = story.scene.light === "夜晚" ? 196 : 246.94;
    story.shots.forEach((shot, i) => {
      const start = sec(i);
      for (let k = 0; k < 6; k++) {
        const note =
          root * 2 ** (([0, 7, 12, 16, 14, 7][k] + [0, -3, -5, 2, 0][i]) / 12);
        fx(
          start + k,
          1.8,
          (t) =>
            0.058 *
            (sine(note, t) + 0.34 * sine(note * 2, t)) *
            Math.exp(-2.6 * t),
        );
      }
      if (shot.sound === "风") {
        let gust = 0;
        fx(
          start,
          6,
          (t) =>
            (gust = 0.965 * gust + 0.035 * noise()) *
            0.19 *
            Math.sin((t * Math.PI) / 6),
        );
      }
      if (shot.sound === "水滴")
        fx(
          start + 0.23,
          0.4,
          (t) => 0.13 * sine(480 + 1160 * t, t) * Math.exp(-10 * t),
        );
      if (shot.sound === "铃声")
        fx(
          start + 0.2,
          1.2,
          (t) => 0.08 * (sine(880, t) + sine(1320, t)) * Math.exp(-4 * t),
        );
      if (shot.sound === "脚步" || shot.sound === "心跳")
        for (let n = 0; n < 6; n++)
          fx(
            start + 0.1 + n * 0.8,
            0.32,
            (t) =>
              (0.15 * sine(85, t) +
                (shot.sound === "脚步" ? 0.11 * noise() : 0)) *
              Math.exp(-16 * t),
          );
    });
  } else {
    const cut = sec(3) + 3;
    let rain = 0;
    fx(0, 30, () => {
      rain = rain * 0.92 + noise() * 0.08;
      return rain * 0.095;
    });
    fx(
      0,
      cut,
      (t) => 0.047 * (sine(55, t) + sine(55.4, t)) + 0.022 * sine(82.4, t),
    );
    for (let i = 0; i < cut - 0.6; i += 1)
      fx(i, 0.6, (t) => 0.095 * sine(75 - 24 * t, t) * Math.exp(-7 * t));
    for (const a of [0.25, 1.1])
      fx(a, 0.5, (t) => 0.125 * sine(128, t) + 0.05 * sine(256, t));
    for (const a of [sec(1) + 4.45, sec(2) + 2.45, sec(2) + 2.72, sec(2) + 3.2])
      fx(
        a,
        0.25,
        (t) => (noise() * 0.18 + sine(820, t) * 0.07) * Math.exp(-14 * t),
      );
    fx(
      cut,
      0.48,
      (t) => (0.38 * noise() + 0.33 * sine(138, t)) * Math.exp(-18 * t),
    );
    fx(
      cut + 0.15,
      8.8,
      (t) => 0.036 * (sine(220, t) + sine(330, t)) * Math.exp(-t * 0.48),
    );
    for (const [a, hz] of [
      [29.36, 740],
      [29.52, 988],
    ])
      fx(a, 0.4, (t) => 0.14 * sine(hz, t) * Math.exp(-8 * t));
  }
  for (const s of index === undefined ? p.shots : [p.shots[index]]) {
    const l = s.line;
    if (!l) continue;
    const file = tmp + "/voice.aiff";
    execFileSync("/usr/bin/say", [
      "-v",
      process.env.DRAMA_VOICE || "Eddy (中文（中国大陆）)",
      "-r",
      p.bible.story ? "184" : "165",
      "-o",
      file,
      "--",
      l.text,
    ]);
    const data = execFileSync(
      ffmpeg.path,
      [
        "-v",
        "error",
        "-i",
        file,
        "-af",
        l.source === "phone"
          ? "highpass=f=350,lowpass=f=2900"
          : "highpass=f=85",
        "-ac",
        "1",
        "-ar",
        "48000",
        "-f",
        "f32le",
        "-",
      ],
      { maxBuffer: 8000000 },
    );
    let pcm = new Float32Array(data.buffer, data.byteOffset, data.length / 4);
    const limit = (l.until - l.at) * 2000;
    if (p.bible.story && pcm.length > limit && pcm.length < limit * 1.85) {
      const fitted = execFileSync(
        ffmpeg.path,
        [
          "-v",
          "error",
          "-f",
          "f32le",
          "-ar",
          "48000",
          "-ac",
          "1",
          "-i",
          "pipe:0",
          "-af",
          "atempo=" + (pcm.length / limit) * 1.04,
          "-f",
          "f32le",
          "-",
        ],
        { input: data, maxBuffer: 8000000 },
      );
      pcm = new Float32Array(
        fitted.buffer,
        fitted.byteOffset,
        fitted.length / 4,
      );
    }
    let peak = 0;
    for (const v of pcm) peak = Math.max(peak, Math.abs(v));
    if (peak < 0.001 || pcm.length > (l.until - l.at) * 2000)
      throw Error(s.id + " 语音为空或超窗");
    for (let i = 0; i < pcm.length; i++)
      mix[l.at * 2000 + i] += (pcm[i] * 0.71) / peak;
  }
  const out = Buffer.alloc(mix.length * 2);
  mix.forEach((v, i) =>
    out.writeInt16LE(Math.round(31000 * Math.tanh(v)), i * 2),
  );
  writeFileSync(
    tmp + "/mix.pcm",
    index === undefined
      ? out
      : out.subarray(index * 6 * rate * 2, (index + 1) * 6 * rate * 2),
  );
}
