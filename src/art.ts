import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import type { Plan } from "./plan.ts";
GlobalFonts.registerFromPath("/System/Library/Fonts/STHeiti Medium.ttc", "Han");
const canvas = createCanvas(720, 1280),
  c = canvas.getContext("2d");
const ink = "#060e1d",
  sky = "#7ceafd",
  ice = "#ddfaff",
  red = "#ff6248",
  steel = "#24445d";
function box(x: number, y: number, w: number, h: number, color: string, r = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function dot(x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}
function line(
  x: number,
  y: number,
  a: number,
  b: number,
  w: number,
  color: string,
) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.stroke();
}
function shape(d: string, color: string) {
  c.fillStyle = color;
  c.fill(new Path2D(d));
}
import { Path2D } from "@napi-rs/canvas";
function label(
  s: string,
  x: number,
  y: number,
  size: number,
  color = ice,
  align: "center" | "left" | "right" = "center",
) {
  c.fillStyle = color;
  c.textAlign = align;
  c.font = "bold " + size + "px Han, sans-serif";
  c.fillText(s, x, y, 650);
}
function glow(x: number, y: number, r: number, col: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => 0.5 - 0.5 * Math.cos(clamp(v) * Math.PI);
const sin = Math.sin;
function room(f: number, on: boolean) {
  box(-200, -200, 1200, 1800, ink);
  glow(120, 460, 820, "#30759b");
  dot(164, 320, 82, "#b4eafb");
  glow(164, 320, 285, "#b4eafb66");
  for (let i = 0; i < 10; i++) {
    const y = 510 + sin(i * 31) * 130;
    box(i * 78, y, 75, 700, "#10283e");
    for (let k = 0; k < 19; k++)
      if (sin(i * 47 + k * 137) > 0.1)
        box(
          i * 78 + 9 + (k % 3) * 20,
          y + 15 + Math.floor(k / 3) * 36,
          9,
          17,
          k % 4 ? steel : "#d79969",
        );
  }
  for (let i = 0; i < 135; i++) {
    const y = (i * 211 + f * (7 + (i % 9))) % 1100,
      x = (i * 337 - y * 0.22 + 1500) % 830;
    line(x, y, x - 9, y + 44, (i % 3) + 1, "#b3eeff44");
  }
  box(281, 0, 19, 900, ink);
  box(0, 785, 730, 500, ink);
  box(0, 760, 730, 9, steel);
  box(466, 0, 300, 890, "#102132");
  box(493, 0, 7, 890, steel);
  if (on) {
    glow(645, 310, 310, "#ff804444");
    box(592, 262, 150, 8, "#fec07e");
    glow(132, 798, 465, "#33cdf466");
  }
}
function phone(last: boolean, t: number) {
  c.save();
  c.translate(364 + (last ? 0 : t < 1.75 ? sin(t * 89) * 6 : 0), 610);
  c.rotate(last ? 0.087 : -0.105);
  const z = 0.87 + t * 0.025;
  c.scale(z, z);
  box(-229, -379, 458, 790, steel, 62);
  box(-223, -376, 446, 778, "#020916", 57);
  box(-210, -361, 420, 746, "#12334a", 48);
  glow(0, -40, 210, "#157b9655");
  box(-65, -342, 130, 21, ink, 12);
  label(last ? "02:01" : "02:00", -142, -313, 19);
  label("▮▮▮", 146, -313, 17);
  label(last ? "定时语音" : "未知来电", 0, -212, 32);
  label(last ? "02:00" : "02:01", 0, -123, 78, sky);
  label(last ? "一分钟前的我" : "来自一分钟后", 0, -70, 26);
  for (let i = -20; i <= 20; i++) {
    const active = last ? t > 1.2 && t < 5.3 : t > 1.7;
    const h = active
      ? 10 + Math.abs(sin(i * 23 + t * 8) * sin(i * 0.49 - t)) * 97
      : 6 + 8 * Math.abs(sin(i * 0.3 + t * 4));
    box(i * 8 - 2, 50 - h / 2, 4, h, i < 0 ? sky : ice, 2);
  }
  const col = last ? red : sky;
  glow(0, 226, 110, col + "55");
  dot(0, 226, 54, col);
  if (last) dot(0, 226, 20, ice);
  else
    shape(
      "M-25 205 L-8 200 L-3 220 L-10 225 Q0 243 10 240 L16 230 L33 238 Q32 261 12 257 Q-26 246 -25 205",
      ink,
    );
  label(
    last ? (t > 5.36 ? "已发送" : "录制留言") : t > 1.7 ? "正在通话" : "来电中",
    0,
    331,
    22,
  );
  c.restore();
}
function lin(t: number) {
  c.save();
  c.translate(-40 + ease((t - 2) / 2) * 44, 100 + sin(t * 2) * 4);
  shape("M-80 1120 L-40 720 Q30 580 184 565 L352 600 Q513 690 552 1120", steel);
  shape("M110 611 L142 472 L333 515 L319 714Z", "#39617a");
  shape(
    "M76 319 Q213 90 412 260 L431 377 L419 429 L463 500 L428 513 Q417 612 376 604 L230 570 L111 483Z",
    "#87b9c8",
  );
  shape(
    "M104 330 L380 294 L353 444 L386 477 L291 508 L326 587 L212 551 L148 460Z",
    "#426b86",
  );
  shape(
    "M55 490 L66 421 L22 444 L39 332 L5 354 L64 231 L25 239 Q118 122 287 134 L253 102 Q399 114 467 255 L432 241 L455 326 L377 279 L386 330 L295 293 L244 413 L198 399 L165 502 L136 480 L108 551Z",
    ink,
  );
  shape(
    "M36 300 Q167 95 337 169 Q178 161 36 300 M126 278 L255 188 L198 203Z",
    sky,
  );
  dot(212, 440, 38, "#6895aa");
  dot(221, 443, 19, steel);
  shape("M300 374 L430 381 L416 450 L325 439Z", ink);
  shape("M312 385 L418 391 L407 438 L334 429Z", "#3c7289");
  line(213, 390, 322, 400, 13, ink);
  const y = 407 + 9 * (1 - ease((t - 2) / 1.2));
  line(353, y, 397, y - 5, 7, ice);
  dot(387, y, 8, ink);
  line(399, 393, 360, 430, 5, "#97efffaa");
  line(421, 541, 379, 533, 5, ink);
  shape(
    "M-10 698 Q148 598 400 802 L236 724 L322 826 Q65 700 -10 830Z",
    "#557691",
  );
  line(403, 787, 490, 1094, 7, sky);
  box(151, 399, 65, 248, ink, 20);
  line(205, 429, 205, 578, 4, sky);
  shape(
    "M92 862 L66 549 L137 434 L171 452 L134 553 L192 496 L219 523 L180 694 L215 873Z",
    "#55849e",
  );
  shape("M18 1160 L37 730 L211 703 L358 1160Z", "#284864");
  line(45, 743, 211, 714, 10, "#749eb1");
  c.restore();
}
function danger(t: number) {
  c.save();
  c.translate(0, 90 - 130 * ease(t / 3));
  box(400, 297, 440, 950, steel, 20);
  box(413, 313, 435, 940, ink, 19);
  for (let i = 0; i < 19; i++) box(472, 365 + i * 42, 230, 15, "#1c3448", 7);
  dot(437, 350, 6, red);
  const x = 395 + 90 * ease(t / 2.6) - 465 * ease((t - 2.55) / 0.46);
  c.save();
  c.translate(x, 671);
  shape(
    "M-620 -23 L-292 -93 L-154 -92 L-19 -44 Q15 -27 -7 -3 L-143 -22 L-163 -4 L-100 29 L-140 118 L-256 152 L-385 82 L-630 171Z",
    "#6397af",
  );
  shape("M-304 -94 L-152 -93 L-19 -43 L-168 -72Z", ice);
  shape("M-630 -51 L-339 -105 L-366 175 L-620 225Z", steel);
  c.restore();
  for (const start of [2.45, 2.72, 3.2]) {
    const a = (t - start) * 1.7;
    if (a < 0 || a > 1) continue;
    glow(469, 607, 470 * (1 - a), "#ff762ee0");
    for (let i = 0; i < 45; i++) {
      const dx = Math.cos(i * 2.39996) * a * (200 + i * 8),
        dy = sin(i * 2.39996) * a * 500 + 230 * a * a;
      line(
        469 + dx,
        607 + dy,
        469 + dx * 0.8,
        607 + dy * 0.8,
        4 * (1 - a),
        "#ffdb81",
      );
    }
  }
  c.restore();
}
function breaker(t: number) {
  c.save();
  c.translate(90 - ease(t / 2) * 130, 0);
  box(318, 322, 341, 490, ink, 17);
  box(333, 337, 309, 460, steel, 10);
  for (const x of [358, 615]) for (const y of [360, 772]) dot(x, y, 7, ink);
  label("总 电 源", 485, 414, 26);
  box(434, 445, 104, 296, ink, 14);
  const y = 485 + 215 * ease((t - 2.4) / 0.6);
  box(387, y - 35, 200, 70, red, 12);
  box(395, y - 31, 184, 9, "#ffb483", 4);
  const x = 478 - 660 * (1 - ease(t / 2.2) + ease((t - 3.8) / 1.45));
  c.translate(x, y);
  shape(
    "M-700 301 L-185 44 L-74 -74 L69 -82 Q118 -32 69 20 L-53 98 L-96 126 L-650 494Z",
    "#759eb3",
  );
  for (let i = 0; i < 3; i++)
    line(19, -51 + i * 23, 84, -52 + i * 20, 4, steel);
  shape("M-747 245 L-201 2 L-80 150 L-665 559Z", steel);
  c.restore();
  if (t >= 3) box(0, 0, 720, 1280, "#02091982");
}
export function draw(p: Plan, f: number) {
  const i = p.shots.findIndex((s) => s.frames[1] > f),
    s = p.shots[i],
    t = (f - s.frames[0]) / 24;
  room(f, i < 3 || (i === 3 && t < 3));
  if (i === 0 || i === 4) phone(i === 4, t);
  if (i === 1) lin(t);
  if (i === 2) danger(t);
  if (i === 3) breaker(t);
  const g = c.createLinearGradient(0, 0, 0, 1280);
  g.addColorStop(0, "#030a18fa");
  g.addColorStop(0.24, "#030a1800");
  g.addColorStop(0.64, "#030a1800");
  g.addColorStop(0.88, "#030a18ed");
  g.addColorStop(1, ink);
  c.fillStyle = g;
  c.fillRect(0, 0, 720, 1280);
  label(p.title, 48, 87, 34, ice, "left");
  dot(505, 76, 6, red);
  label("动态分镜预览", 672, 83, 21, ice, "right");
  for (let k = 0; k < 5; k++)
    box(48 + k * 126, 118, 118, 4, k === i ? red : k < i ? sky : steel);
  if (s.overlay) label(s.overlay, 360, 1047, 25, sky);
  else if (!s.line) label("［ " + s.sfx + " ］", 360, 1047, 25, sky);
  if (s.line && f >= s.line.at && f < s.line.until)
    label(s.line.text, 360, 1125, 41);
  label("0" + (i + 1) + "  /  " + s.beat, 48, 1213, 23, sky, "left");
  label(
    "00:" + String(Math.floor(f / 24)).padStart(2, "0") + "  /  00:30",
    672,
    1213,
    22,
    ice,
    "right",
  );
  return canvas;
}
