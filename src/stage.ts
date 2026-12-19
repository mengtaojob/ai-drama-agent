import { createCanvas, GlobalFonts, type SKRSContext2D } from "@napi-rs/canvas";
import type { Story } from "./writer.ts";
GlobalFonts.registerFromPath("/System/Library/Fonts/STHeiti Medium.ttc", "Han");
const { sin, cos, PI } = Math;
export const pigments = {
  红: "#ee5941",
  蓝: "#4884cd",
  黄: "#ffa339",
  绿: "#55a88c",
  紫: "#b984db",
  白: "#fff1cd",
};
const skies = {
  夜晚: ["#081534", "#1d5792", "#85e8ee"],
  清晨: ["#304879", "#81b7c2", "#ffe4a0"],
  日落: ["#442351", "#ec7658", "#ffd989"],
  白天: ["#165085", "#6dcce0", "#fff1b4"],
};
export function pen(c: SKRSContext2D) {
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    col: string,
    r = 0,
  ) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function oval(x: number, y: number, w: number, h: number, col: string) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, PI * 2);
    c.fill();
  }
  function poly(points: number[], col: string) {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2)
      c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  }
  function icon(s: string, x: number, y: number, size: number) {
    c.font = size + 'px "Apple Color Emoji", Han';
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.fillText(s, x, y + size * 0.32, size * 1.4);
  }
  return { rect, oval, poly, icon };
}
export function stage({ scene: { setting, light } }: Story) {
  const img = createCanvas(880, 1280),
    c = img.getContext("2d"),
    { rect, oval, poly } = pen(c);
  const [top, mid, base] = skies[light],
    night = light === "夜晚" || setting === "太空";
  const sky = c.createLinearGradient(0, 0, 0, 1120);
  sky.addColorStop(0, top);
  sky.addColorStop(0.49, mid);
  sky.addColorStop(0.72, base);
  sky.addColorStop(1, top);
  c.fillStyle = sky;
  c.fillRect(0, 0, 880, 1280);
  if (night)
    for (let i = 0; i < 184; i++)
      oval((i * 257) % 880, (i * 173) % 725, 1 + (i % 2), 1 + (i % 2), "#fff9");
  for (let i = 5; i > 0; i--)
    oval(594, 430, 72 + 19 * i, 72 + 19 * i, "#fff1d811");
  oval(594, 430, 80, 80, night ? "#fff5d4" : "#ffefaf");
  const desert = setting === "沙漠",
    forest = setting === "森林";
  for (let k = 0; k < 4; k++) {
    const pts = [0, 1280];
    for (let x = 0; x <= 900; x += 10)
      pts.push(
        x,
        650 +
          77 * k +
          64 * sin(x * 0.007 + k * 3) +
          (desert ? 9 : 38) * cos(x * 0.014 + k),
      );
    poly(
      [...pts, 900, 1280],
      (desert
        ? ["#fdad62", "#df744b", "#af5141", "#582e44"]
        : ["#416987", "#33536b", "#1c3b58", "#12243f"])[k],
    );
  }
  if (forest || setting === "山谷")
    for (let i = 0; i < 70; i++) {
      const x = (i * 293) % 880,
        h = (forest ? 120 : 50) + (i % 8) * 19 + Math.abs(x - 440) * 0.4;
      for (let j = 0; j < 3; j++) {
        const y = 840 - h + j * h * 0.18,
          w = h * (0.13 + j * 0.032);
        poly(
          [x, y, x - w, y + h * 0.54, x + w, y + h * 0.54],
          i % 3 ? "#164453" : "#126067",
        );
      }
    }
  if (setting === "海边") {
    rect(0, 692, 880, 258, "#1c6286");
    for (let i = 0; i < 340; i++)
      rect(
        (i * 127) % 880,
        693 + ((i * 113) % 235),
        9 + (i % 64),
        2 + (i % 4),
        i % 3 ? "#d2ffff48" : "#092d5466",
      );
    for (let y = 0; y < 24; y++)
      rect(
        562 + sin(y) * 27,
        695 + y * 7,
        72 + 34 * sin(y * 3),
        4,
        "#fff6bf99",
      );
  }
  if (setting === "城市" || setting === "室内")
    for (let i = 0; i < 14; i++) {
      const y = 500 + ((i * 157) % 280);
      rect(i * 65, y, 60, 500, "#172a48");
      for (let j = 0; j < 30; j++)
        if (sin(i * 91 + j) > 0.2)
          rect(
            i * 65 + 7 + (j % 3) * 17,
            y + 14 + Math.floor(j / 3) * 25,
            9,
            14,
            base,
          );
    }
  if (setting === "室内") {
    rect(0, 740, 880, 540, "#40273b");
    for (const x of [0, 412, 766]) rect(x, 0, 88, 750, "#191833");
  }
  if (setting === "太空") {
    oval(150, 541, 111, 111, "#c69fbf");
    oval(150, 541, 190, 13, "#ffdec9");
  }
  oval(
    465,
    1160,
    960,
    300,
    forest ? "#164338" : desert ? "#8e4540" : "#12223b",
  );
  for (let i = 0; i < 73; i++)
    oval(
      (i * 197) % 880,
      882 + ((i * 41) % 161),
      3 + (i % 14),
      2 + (i % 5),
      "#fff2",
    );
  return img;
}
export function actor({ hero }: Story) {
  const img = createCanvas(400, 450),
    c = img.getContext("2d"),
    { oval, rect, poly, icon } = pen(c);
  const color = pigments[hero.coat],
    dark = "#121c33",
    white = "#ffefcf";
  c.translate(200, 240);
  if (hero.kind === "其他") {
    icon(hero.icon, 0, 0, 268);
    return img;
  }
  const cat = hero.kind === "猫",
    bot = hero.kind === "机器人";
  if (cat) {
    c.strokeStyle = color;
    c.lineWidth = 30;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-40, 125);
    c.bezierCurveTo(-212, 162, -169, 25, -123, 64);
    c.stroke();
  }
  for (const x of [-44, 44]) rect(x - 25, 96, 50, 75, dark, 20);
  rect(-83, -10, 166, 154, color, cat ? 70 : 38);
  if (cat) {
    oval(0, 88, 46, 55, white);
    for (const d of [-1, 1]) {
      poly([d * 120, -68, d * 102, -202, d * 12, -112], color);
      poly([d * 105, -89, d * 96, -169, d * 48, -112], "#ed7551");
    }
  } else if (bot) {
    rect(-5, -180, 10, 62, white);
    oval(0, -182, 16, 16, "#ff6849");
    rect(-36, 54, 72, 22, white, 10);
  } else {
    oval(0, -62, 122, 121, dark);
    rect(-117, -89, 234, 134, dark, 53);
  }
  if (bot) {
    rect(-126, -140, 252, 168, color, 60);
    rect(-106, -120, 212, 123, dark, 46);
  } else oval(0, -54, 121, 98, cat ? color : "#ffcd9b");
  if (!cat && !bot) {
    oval(-46, -126, 81, 47, dark);
    oval(61, -130, 65, 43, dark);
  }
  for (const d of [-1, 1]) {
    oval(d * 46, -51, 12, bot ? 26 : 18, bot ? "#a8f9ff" : dark);
    oval(d * 46 + 3, -58, 4, 5, "white");
    if (cat) {
      for (let j = 0; j < 3; j++) rect(d * 94 - 24, -30 + j * 13, 48, 3, white);
      oval(d * 14, -13, 20, 14, white);
    }
  }
  if (cat) poly([-10, -23, 10, -23, 0, -13], dark);
  if (!bot)
    rect(-82, 25, 164, 22, hero.coat === "红" ? "#ffe391" : "#ed5541", 11);
  return img;
}
