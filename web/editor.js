import { $, esc, icon, icons, state, dirty, frame, two } from "./app.js";
const tabs = [
  ["scroll-text", "剧本"],
  ["user-round", "角色"],
  ["map-pin", "场景"],
];
function field(label, key, value, options) {
  const attrs = ' data-key="' + key + '" required ';
  const val = esc(value);
  let control;
  if (Array.isArray(options))
    control =
      "<select" +
      attrs +
      ">" +
      options
        .map(
          (x) =>
            "<option " +
            (x === value ? "selected" : "") +
            ">" +
            x +
            "</option>",
        )
        .join("") +
      "</select>";
  else if (options > 1)
    control =
      '<textarea rows="' +
      options +
      '" maxlength="' +
      (key === "line" ? 18 : 120) +
      '"' +
      attrs +
      ">" +
      val +
      "</textarea>";
  else
    control =
      '<input maxlength="' +
      ({ title: 18, icon: 12, prop: 12 }[key] || 120) +
      '"' +
      attrs +
      'value="' +
      val +
      '">';
  return "<label>" + label + control + "</label>";
}
function bind(el, obj) {
  el.querySelectorAll("[data-key]").forEach(
    (input) =>
      (input.oninput = () => {
        obj[input.dataset.key] = input.value;
        dirty();
      }),
  );
}
export function sheet() {
  const { tab, p } = state,
    s = p.story,
    h = s.hero,
    l = s.scene;
  $("#tabs").innerHTML = tabs
    .map(
      ([i, t], n) =>
        '<button class="' +
        (n === tab ? "active" : "") +
        '">' +
        icon(i) +
        t +
        "</button>",
    )
    .join("");
  $("#tabs")
    .querySelectorAll("button")
    .forEach(
      (b, n) =>
        (b.onclick = () => {
          state.tab = n;
          sheet();
        }),
    );
  const el = $("#sheet");
  if (tab === 0) {
    el.innerHTML =
      '<div class="sectionTitle">故事设定</div>' +
      field("片名", "title", s.title) +
      field("类型", "genre", s.genre) +
      field("剧情梗概", "synopsis", s.synopsis, 4) +
      '<div class="sectionTitle ruled">原始创意</div><blockquote>' +
      esc(p.prompt) +
      '</blockquote><button class="wide" id="script">' +
      icon("file-pen-line") +
      "编辑完整剧本</button>";
    bind(el, s);
    $("#script").onclick = () => document.dispatchEvent(new Event("script"));
  } else if (tab === 1) {
    el.innerHTML =
      '<img class="portrait" alt="角色参考图" src="' +
      frame("lead") +
      '">' +
      field("角色名", "name", h.name) +
      '<div class="pair">' +
      field("形象", "kind", h.kind, ["人", "猫", "机器人", "其他"]) +
      field("主色", "coat", h.coat, ["红", "黄", "蓝", "绿", "紫", "白"]) +
      "</div>" +
      field("角色符号", "icon", h.icon) +
      field("外貌", "look", h.look, 2) +
      field("性格", "personality", h.personality, 2) +
      field("行动目标", "goal", h.goal, 2);
    bind(el, h);
  } else {
    el.innerHTML =
      '<img class="portrait scene" alt="场景参考图" src="' +
      frame("stage") +
      '">' +
      field("场景名称", "name", l.name) +
      '<div class="pair">' +
      field("地点", "setting", l.setting, [
        "海边",
        "森林",
        "城市",
        "室内",
        "太空",
        "山谷",
        "沙漠",
      ]) +
      field("光线", "light", l.light, ["夜晚", "清晨", "日落", "白天"]) +
      "</div>" +
      field("环境细节", "detail", l.detail, 4);
    bind(el, l);
  }
  icons();
}
export function inspect() {
  const s = state.p.story.shots[state.index];
  $("#number").textContent = "SHOT " + two(state.index + 1);
  $("#inspector").innerHTML =
    field("镜头标题", "beat", s.beat) +
    field("画面描述", "action", s.action, 2) +
    '<div class="pair">' +
    field("景别", "focus", s.focus, ["人物", "道具", "全景"]) +
    field("动作", "motion", s.motion, [
      "走近",
      "举起",
      "落下",
      "飞起",
      "静止",
      "奔跑",
    ]) +
    "</div>" +
    field("角色台词 · 内心独白", "line", s.line, 2) +
    x27<div class="pair triple">x27 +
    field("环境音效", "sound", s.sound, [
      "风",
      "水滴",
      "铃声",
      "脚步",
      "心跳",
      "静默",
    ]) +
    field("道具", "prop", s.prop) +
    field("图标", "icon", s.icon) +
    '</div><button class="wide lilac" id="rewrite">' +
    icon("sparkles") +
    "重新生成此镜头</button>";
  bind($("#inspector"), s);
  $("#rewrite").onclick = () => document.dispatchEvent(new Event("rewrite"));
  icons();
}
document.addEventListener("openproject", () => {
  sheet();
  inspect();
});
document.addEventListener("saved", () => {
  const img = $(".portrait");
  if (img) img.src = frame(state.tab === 1 ? "lead" : "stage");
});
import { modal, task, api, url, save } from "./app.js";
document.addEventListener("script", () => {
  const { shots } = state.p.story;
  modal(
    "编辑完整剧本",
    shots
      .map(
        (s, i) =>
          "<fieldset><legend>" +
          two(i + 1) +
          "　" +
          esc(s.beat) +
          " · " +
          i * 6 +
          "–" +
          (i + 1) * 6 +
          " 秒</legend>" +
          field("画面", "action", s.action, 2) +
          field("台词", "line", s.line) +
          "</fieldset>",
      )
      .join("") + '<button class="primary wide">应用剧本</button>',
    () => {
      document
        .querySelectorAll("fieldset")
        .forEach((f, i) =>
          f
            .querySelectorAll("[data-key]")
            .forEach((x) => (shots[i][x.dataset.key] = x.value)),
        );
      $("dialog").close();
      inspect();
      dirty();
    },
  );
});
