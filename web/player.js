import {
  $,
  icon,
  icons,
  state,
  two,
  frame,
  task,
  api,
  url,
  modal,
  esc,
  toast,
  save,
} from "./app.js";
const v = $("video"),
  still = $("#still"),
  refresh = $("#refresh");
const button = (id, glyph, name) =>
  '<button class="plain" id="' +
  id +
  '" aria-label="' +
  name +
  '" title="' +
  name +
  '">' +
  icon(glyph) +
  "</button>";
$("#controls").innerHTML =
  '<input aria-label="播放进度" type="range" min="0" max="30" step=".01" value="0" id="seek"><div class="transport"><span id="time"></span><div>' +
  button("back", "skip-back", "上一镜头") +
  button("play", "play", "播放或暂停") +
  button("ahead", "skip-forward", "下一镜头") +
  "</div><div>" +
  button("mute", "volume-2", "静音或开启声音") +
  button("full", "maximize", "全屏播放") +
  "</div></div>";
function time() {
  const t = state.p?.ready ? v.currentTime : state.index * 6;
  $("#time").innerHTML = "00:" + two(Math.floor(t)) + " <small>/ 00:30</small>";
  $("#seek").value = t;
  $("#seek").style.setProperty("--progress", (t / 30) * 100 + "%");
}
v.addEventListener("timeupdate", time);
$("#seek").oninput = (e) => (v.currentTime = Number(e.target.value));
$("#play").onclick = () =>
  v.paused ? v.play().catch(() => toast("视频暂时无法播放")) : v.pause();
v.onplay = v.onpause = () => {
  $("#play").innerHTML = icon(v.paused ? "play" : "pause");
  icons();
};
$("#back").onclick = () => (v.currentTime = Math.max(0, state.index - 1) * 6);
$("#ahead").onclick = () => (v.currentTime = Math.min(4, state.index + 1) * 6);
$("#mute").onclick = () => {
  v.muted = !v.muted;
  $("#mute").innerHTML = icon(v.muted ? "volume-x" : "volume-2");
  icons();
};
$("#full").onclick = () =>
  v.requestFullscreen?.() || v.webkitEnterFullscreen?.();
v.onclick = $("#play").onclick;
document.addEventListener("keydown", (e) => {
  if (
    e.code === "Space" &&
    !$("dialog").open &&
    !state.busy &&
    e.target === document.body
  ) {
    e.preventDefault();
    $("#play").click();
  }
});
function show() {
  const { ready, revision } = state.p;
  v.hidden = !ready;
  still.hidden = ready;
  refresh.hidden = ready;
  $("#controls")
    .querySelectorAll("input,button")
    .forEach((b) => (b.disabled = !ready));
  if (ready) {
    v.poster = frame(state.index);
    v.src = url() + "/video/" + revision;
    v.currentTime = state.index * 6;
  } else {
    v.pause();
    if (!state.dirty) still.src = frame(state.index);
    refresh.innerHTML = icon("clapperboard") + "生成视频预览";
    icons();
  }
  time();
}
document.addEventListener("openproject", show);
document.addEventListener("saved", show);
document.addEventListener("changed", () => {
  v.pause();
  if (!v.hidden) {
    still.src = frame(state.index);
    show();
  }
});
refresh.onclick = () =>
  task("正在本地配音、渲染和检查视频…", async () => {
    await api(url() + "/render", { revision: state.p.revision });
    state.p.ready = true;
    show();
  });
$("#export").onclick = async () => {
  try {
    await save();
    const p = state.p;
    const { episode } = await api(url() + "/ai");
    const link = (address, file, text, glyph) =>
      '<a class="entry" href="' +
      url() +
      address +
      '" download="' +
      esc(p.story.title) +
      file +
      '">' +
      icon(glyph) +
      text +
      "</a>";
    modal(
      "导出作品",
      (episode
        ? link(
            "/ai/file/episode/episode.mp4?v=" + episode,
            "-AI.mp4",
            "AI 成片 · MP4",
            "sparkles",
          ) +
          link(
            "/ai/file/episode/manifest.json?v=" + episode,
            "-manifest.json",
            "AI 生成记录 · JSON",
            "file-json",
          )
        : "") +
        (p.ready
          ? link("/video/" + p.revision, ".mp4", "预览视频 · MP4", "film")
          : "<p>当前版本尚未生成二维分镜预览。</p>") +
        link("/script", ".md", "完整剧本 · Markdown", "scroll-text") +
        link("/plan", ".json", "分镜计划 · JSON", "file-json"),
    );
  } catch (e) {
    toast(e.message);
  }
};
document.addEventListener("seekshot", () => queueMicrotask(time));
$("#clip").onclick = () => {
  v.pause();
  task("仅渲染选中镜头的 144 帧与配音…", async () => {
    const index = state.index,
      revision = state.p.revision;
    await api(url() + "/render", { revision, index });
    const src = url() + "/clip/" + revision + "/" + index;
    modal(
      "镜头 " + two(index + 1) + " · 6 秒预览",
      '<video class="solo" src="' +
        src +
        '" controls autoplay playsinline></video><a class="entry" href="' +
        src +
        '" download="shot-' +
        two(index + 1) +
        '.mp4">下载此镜头</a>',
    );
  });
};
$("dialog").addEventListener("close", () => $("dialog video")?.pause());
