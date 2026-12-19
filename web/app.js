export const $ = (s) => document.querySelector(s);
export const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const icon = (n) => '<i data-lucide="' + n + '"></i>';
export const icons = () => window.lucide.createIcons();
export const state = { p: null, index: 0, tab: 0, dirty: false, busy: false };
export const url = () => "/api/projects/" + state.p.id;
export const frame = (i) => url() + "/frame/" + i + "?v=" + state.p.revision;
export const two = (i) => String(i).padStart(2, "0");
let timer, notice;
export function toast(message, hold = false) {
  clearTimeout(notice);
  $("#toast").hidden = false;
  $("#toast").textContent = message;
  if (!hold) notice = setTimeout(() => ($("#toast").hidden = true), 4000);
}
export async function api(path, data) {
  const r = await fetch(
    path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  const out = await r.json();
  if (!r.ok) throw Error(out.error || "请求失败");
  return out;
}
const dialog = $("dialog");
$("#close").onclick = () => dialog.close();
export function modal(title, html, fn) {
  $("#heading").textContent = title;
  $("#content").innerHTML = html;
  $("form").onsubmit = (e) => {
    e.preventDefault();
    if (fn) fn(new FormData(e.target));
  };
  dialog.showModal();
  icons();
}
export async function task(message, fn) {
  if (state.busy) return;
  dialog.close();
  state.busy = true;
  document.body.inert = true;
  const label = () => (typeof message === "function" ? message() : message);
  toast(label(), true);
  const started = Date.now();
  const ticker = setInterval(() => {
    $("#toast").textContent =
      label() + "　" + Math.floor((Date.now() - started) / 1000) + " 秒";
  }, 1000);
  try {
    await save();
    await fn();
    $("#toast").hidden = true;
  } catch (e) {
    toast(e.message);
  } finally {
    clearInterval(ticker);
    document.body.inert = false;
    state.busy = false;
  }
}
function saved(text = "已保存") {
  $("#saved").innerHTML =
    icon(state.dirty ? "cloud" : "cloud-check") + esc(text);
  icons();
}
let saving;
export async function save() {
  clearTimeout(timer);
  if (saving) await saving;
  if (!state.dirty) return;
  const p = state.p,
    body = JSON.stringify(p);
  saving = api(url(), p)
    .then((updated) => {
      const changed = JSON.stringify(p) !== body;
      p.revision = updated.revision;
      p.ready = false;
      state.dirty = changed;
      if (!changed) {
        p.updated = updated.updated;
        saved();
        $("#name").textContent = p.story.title;
        document.dispatchEvent(new Event("saved"));
      }
    })
    .finally(() => {
      saving = null;
    });
  await saving;
  if (state.dirty) await save();
}
export function dirty() {
  state.dirty = true;
  state.p.ready = false;
  saved("待保存");
  clearTimeout(timer);
  timer = setTimeout(
    () =>
      save().catch((e) => {
        saved("未保存");
        toast(e.message);
      }),
    850,
  );
  document.dispatchEvent(new Event("changed"));
}
window.onbeforeunload = (e) => {
  if (state.dirty || state.busy) {
    e.preventDefault();
    e.returnValue = true;
  }
};
function open(p) {
  Object.assign(state, { p, index: 0, tab: 0, dirty: false });
  localStorage.project = p.id;
  $("#name").textContent = p.story.title;
  saved();
  document.dispatchEvent(new Event("openproject"));
  icons();
}
$("#library").onclick = async () => {
  try {
    await save();
    const entries = await api("/api/projects");
    modal(
      "本地项目",
      entries
        .map(
          (x) =>
            '<button class="entry" type="button" data-id="' +
            x.id +
            '">' +
            icon("film") +
            "<b>" +
            esc(x.title) +
            '</b><span class="spacer"></span><small>' +
            new Date(x.updated).toLocaleString("zh-CN") +
            "</small></button>",
        )
        .join(""),
    );
    for (const b of document.querySelectorAll("[data-id]"))
      b.onclick = () =>
        task("读取项目…", async () =>
          open(await api("/api/projects/" + b.dataset.id)),
        );
  } catch (e) {
    toast(e.message);
  }
};
$("#create").onclick = () =>
  modal(
    "新建短剧",
    '<label>一句话创意<textarea name="idea" required minlength="2" maxlength="500" rows="5" placeholder="例：清晨，森林里的机器人用最后一滴水救活了一朵花。"></textarea></label><p>单主角 · 单场景 · 5 个镜头 · 30 秒</p><button class="primary wide">' +
      icon("sparkles") +
      "生成剧本与分镜</button>",
    (data) =>
      task("本地模型正在编写剧本和分镜，请稍候…", async () =>
        open(
          await api("/api/projects", {
            prompt: data.get("idea").trim().replace(/\s+/g, " "),
          }),
        ),
      ),
  );
async function init() {
  icons();
  const status = () =>
    api("/api/status").then(({ model, online }) => {
      $("#model").textContent = online ? model + " · 本地" : "模型离线";
      $("#model").classList.toggle("online", online);
    });
  status();
  setInterval(status, 30000);
  const list = await api("/api/projects");
  open(
    await api(
      "/api/projects/" +
        (list.find((x) => x.id === localStorage.project) || list[0]).id,
    ),
  );
}
Promise.all([import("./track.js"), import("./player.js"), import("./ai.js")])
  .then(init)
  .catch((e) => toast(e.message, true));
