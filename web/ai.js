import {
  $,
  api,
  state,
  toast,
  task,
  modal,
  url,
  two,
  esc,
  icon,
  save,
} from "./app.js";

import { castPanel, bindCast } from "./cast.js";
import { reviewPanel } from "./review.js";
import { controls, readControls, settings } from "./direction.js";
const base = () => url() + "/ai";
let selected = 0;
const storageKey = (i) =>
  "ai:" +
  state.p.id +
  ":" +
  JSON.stringify([
    state.p.story.hero,
    state.p.story.scene,
    state.p.story.shots[i],
  ]);
function file(i, name, version) {
  return base() + "/file/" + i + "/" + name + "?v=" + version;
}
function edit(i) {
  return JSON.parse(localStorage.getItem(storageKey(i)) || "{}");
}
function saveForm() {
  if (!$("#aiPrompt")) return;
  localStorage.setItem(
    storageKey(selected),
    JSON.stringify({
      director: readControls(),
      prompt: $("#aiPrompt").value,
      seed: $("#aiSeed").value,
    }),
  );
}
function job(message, fn) {
  saveForm();
  task(message, async () => {
    try {
      await fn();
      await show();
    } catch (e) {
      await show(e.message);
    }
  });
}
async function suggest(i) {
  const { prompt } = await api(base() + "/prompt", {
    revision: state.p.revision,
    index: i,
  });
  localStorage.setItem(storageKey(i), JSON.stringify({ ...edit(i), prompt }));
  return prompt;
}
async function run(mode, i) {
  const draft = edit(i);
  const seed = Number(draft.seed || 1000 + i);
  const request = { revision: state.p.revision, mode };
  if (mode !== "assemble")
    Object.assign(request, {
      ...settings(mode, draft.director),
      seed,
      index: i,
      prompt: draft.prompt?.trim() || (await suggest(i)),
    });
  return api(base() + "/run", request);
}
async function show(error = "") {
  const [info, status] = await Promise.all([
    api(base()),
    api(base() + "/health"),
  ]);
  const i = selected,
    s = state.p.story.shots[i],
    a = info.shots[i],
    d = edit(i);
  const count = info.shots.filter((s) => s.video).length;
  const files = info.shots
    .map(
      (x, n) =>
        '<button type="button" class="aiTab ' +
        (n === i ? "here" : "") +
        '">' +
        two(n + 1) +
        " · " +
        esc(state.p.story.shots[n].beat) +
        (x.video ? " ✓" : "") +
        "</button>",
    )
    .join("");
  const img = a.image ? file(i, "keyframe.png", a.image.id) : "";
  const clip = a.video ? file(i, "motion.mp4", a.video.id) : "";
  const film = info.episode ? file("episode", "episode.mp4", info.episode) : "";
  const media = (title, src, kind, alt, detail) =>
    '<div class="asset"><h3>' +
    title +
    '</h3><div class="canvas">' +
    (src
      ? kind === "img"
        ? '<img src="' + src + '" alt="AI 关键帧">'
        : '<video playsinline controls loop src="' + src + '"></video>'
      : "<span>" +
        icon(kind === "img" ? "image" : "clapperboard") +
        alt +
        "</span>") +
    "</div>" +
    (src
      ? '<a download href="' + src + '">' + icon("download") + detail + "</a>"
      : "") +
    "</div>";
  modal(
    "AI 制片 · 本地推理",
    `<div id="aiPanel">
 <div class="aiTabs">${files}</div>
 ${error ? '<p class="aiError">' + esc(error) + "</p>" : ""}
 <div class="modelHealth">${status.ready ? "Apple Metal　·　SD 1.5　+　AnimateDiff Lightning　已就绪" : status.image ? "SD 1.5 已就绪，视频模型待安装" : "模型或 MPS 尚未就绪 · 请运行 npm run models:setup 并检查 models:check"}</div>
 ${castPanel(info, status, i, d.director, base())}
 ${controls(info, status, i, d.director)}
 ${a.video ? reviewPanel(info.reviews?.[i], file(i, "sequence.png", a.video.id)) : ""}
 <div class="aiGrid">
 <div class="aiForm"><b>镜头 ${two(i + 1)} · ${esc(s.focus)}</b>
 <p>${esc(s.action)}</p>
 <label>英文画面提示词<textarea id="aiPrompt" rows="5" maxlength="500" placeholder="留空时，自动使用本地 Qwen 翻译角色、场景与动作。">${esc(d.prompt ?? a.video?.prompt ?? a.image?.prompt ?? "")}</textarea></label>
 <div class="seed"><input aria-label="随机种子" type="number" id="aiSeed" min="0" max="2147483647" value="${esc(d.seed ?? a.video?.seed ?? a.image?.seed ?? 1000 + i)}"><button type="button" id="dice" title="换随机种子">${icon("dices")}</button><button type="button" id="translate">本地翻译</button></div>
 <p>相同提示词和种子用于复现构图。换种子可重试。</p>
 <button type="button" class="wide" data-mode="image">${icon("image")} 生成关键帧</button>
 <div class="pair"><button type="button" class="primary" data-mode="t2v">文生视频</button><button type="button" class="lilac" data-mode="i2v" ${img ? "" : "disabled"}>图生视频</button></div></div>
 ${media("关键帧", img, "img", "等待生图", "PNG · 耗时 " + a.image?.seconds + " 秒")}
 ${media("动态镜头", clip, "video", "等待视频", "MP4 · 耗时 " + a.video?.seconds + " 秒")}
 </div>
 <p>AnimateDiff 每镜生成 24 个原始帧，插帧导出 6 秒静音视频。批量制作优先生成关键帧，再逐镜图生视频。五镜齐备后合成全片，加入配音、环境音和字幕。</p>
 ${a.video?.medianChange > 35 ? '<p class="aiError">相邻帧变化较大，请检查是否出现闪烁或角色漂移。可尝试先生成关键帧，再用图生视频。</p>' : ""}
 <div class="aiBottom"><b>视频 ${count} / 5</b><span class="spacer"></span>${film ? '<a href="' + film + '" download>下载全片</a><button type="button" id="watch">播放成片</button>' : ""}
 <button type="button" id="batch" class="primary">${count === 5 ? "合成 30 秒视频" : "补齐缺失镜头并合成"}</button></div></div>`,
  );
  bindCast(info, i, base(), job, saveForm, show);
  document.querySelectorAll(".aiTab").forEach(
    (b, n) =>
      (b.onclick = async () => {
        saveForm();
        selected = n;
        await show();
      }),
  );
  $("[data-mode=image]").disabled = !status.image;
  $("[data-mode=t2v]").disabled = !status.ready;
  $("[data-mode=i2v]").disabled = !status.ready || !img;
  $("#batch").disabled = count !== 5 && !status.ready;
  document
    .querySelectorAll("[data-direct]")
    .forEach((el) => (el.onchange = saveForm));
  $("#aiPrompt").oninput = $("#aiSeed").oninput = saveForm;
  if ($("#review"))
    $("#review").onclick = () =>
      job("Qwen 正在本机比对剧本和抽帧…", () =>
        api(base() + "/review", {
          index: i,
          revision: state.p.revision,
          video: a.video.id,
        }),
      );
  $("#dice").onclick = () => {
    $("#aiSeed").value = Math.floor(Math.random() * 2147483647);
    saveForm();
  };
  $("#translate").onclick = () => job("正在本地翻译…", () => suggest(i));
  document
    .querySelectorAll("[data-mode]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          job("正在进行本地扩散推理，镜头 " + two(i + 1) + "…", () =>
            run(b.dataset.mode, i),
          )),
    );
  if (film)
    $("#watch").onclick = () =>
      modal(
        "AI 成片 · 30 秒",
        '<video class="solo" controls autoplay playsinline src="' +
          film +
          '"></video>',
      );
  let step = "准备开始…";
  $("#batch").onclick = () =>
    job(
      () => step,
      async () => {
        for (const [n, item] of info.shots.entries())
          if (!item.video) {
            selected = n;
            if (!item.image) {
              step = "镜头 " + (n + 1) + "/5 · 生成关键帧";
              await run("image", n);
            } else if (!edit(n).prompt) {
              localStorage.setItem(
                storageKey(n),
                JSON.stringify({
                  ...edit(n),
                  prompt: item.image.prompt,
                  seed: item.image.seed,
                }),
              );
            }
            step = "镜头 " + (n + 1) + "/5 · 时序扩散与插帧";
            await run("i2v", n);
          }
        step = "混合配音、烧录字幕和检查成片";
        await run("assemble", 0);
      },
    );
}
$("#ai").onclick = async () => {
  $("article video").pause();
  try {
    await save();
    selected = state.index;
    await show();
  } catch (e) {
    toast(e.message);
  }
};
