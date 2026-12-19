import {
  $,
  icon,
  esc,
  icons,
  state,
  two,
  frame,
  dirty,
  task,
  api,
  url,
  modal,
} from "./app.js";
import { inspect } from "./editor.js";
const video = $("video");
const button = (id, glyph, title) =>
  '<button class="plain" id="' +
  id +
  '" title="' +
  title +
  '" aria-label="' +
  title +
  '">' +
  icon(glyph) +
  "</button>";
$("#moves").innerHTML =
  button("prev", "arrow-left", "镜头左移") +
  button("next", "arrow-right", "镜头右移");
function active() {
  document
    .querySelectorAll(".clip")
    .forEach((b, i) => b.classList.toggle("selected", state.index === i));
  $("#prev").disabled = state.index === 0;
  $("#next").disabled = state.index === 4;
}
function select(i, seek = true) {
  if (seek) document.dispatchEvent(new Event("seekshot"));
  if (state.index !== i) {
    state.index = i;
    inspect();
    active();
    $("#inspector").scrollTop = 0;
  }
  if (seek) {
    video.pause();
    if (state.p.ready) video.currentTime = i * 6;
    else $("#still").src = frame(i);
  }
}
function move(from, to) {
  if (from === to || to < 0 || to > 4) return;
  const shots = state.p.story.shots;
  shots.splice(to, 0, ...shots.splice(from, 1));
  dirty();
  select(to);
  inspect();
  track();
}
$("#prev").onclick = () => move(state.index, state.index - 1);
$("#next").onclick = () => move(state.index, state.index + 1);
function track() {
  $("#track").innerHTML = state.p.story.shots
    .map(
      (s, i) =>
        '<button draggable="true" class="clip"><img draggable="false" src="' +
        frame(i) +
        '" alt=""><div><small>' +
        two(i + 1) +
        "　·　6s</small><b>" +
        esc(s.beat) +
        "</b><span>" +
        esc(s.focus + " · " + s.motion) +
        "</span></div></button>",
    )
    .join("");
  let start;
  document.querySelectorAll(".clip").forEach((b, i) => {
    b.onclick = () => select(i);
    b.ondragstart = () => (start = i);
    b.ondragover = (e) => {
      if (start !== undefined) e.preventDefault();
    };
    b.ondrop = (e) => {
      e.preventDefault();
      if (start !== undefined) move(start, i);
    };
    b.ondragend = () => (start = undefined);
  });
  active();
}
document.addEventListener("openproject", track);
document.addEventListener("saved", track);
video.ontimeupdate = () => {
  if (!state.p?.ready) return;
  const i = Math.min(4, Math.floor(video.currentTime / 6));
  select(i, false);
};
document.addEventListener("rewrite", () => {
  video.pause();
  const index = state.index,
    s = state.p.story.shots[index];
  modal(
    "重新生成镜头 " + two(index + 1),
    "<blockquote>" +
      esc(s.action) +
      '</blockquote><label>修改意见（可选）<textarea name="note" maxlength="300" rows="3" placeholder="例如：用道具特写，突出紧张感"></textarea></label><p>仅重写此镜头，保留其余四镜。</p><button class="wide primary">' +
      icon("sparkles") +
      "生成候选</button>",
    (data) => {
      video.pause();
      task("正在本地重写镜头 " + two(index + 1) + "…", async () => {
        const candidate = await api(url() + "/revise", {
          index,
          revision: state.p.revision,
          note: data.get("note"),
        });
        modal(
          "镜头 " + two(index + 1) + " · 候选对比",
          [s, candidate]
            .map(
              (c, i) =>
                "<fieldset><legend>" +
                (i ? "新候选" : "当前版本") +
                "</legend><b>" +
                esc(c.beat) +
                "</b><p>" +
                esc([c.focus, c.motion, c.prop, c.icon, c.sound].join(" · ")) +
                "</p>" +
                esc(c.action) +
                "<blockquote>" +
                esc(c.line) +
                "</blockquote></fieldset>",
            )
            .join("") + '<button class="wide primary">采用新镜头</button>',
          () => {
            $("dialog").close();
            state.p.story.shots[index] = candidate;
            dirty();
            select(index);
            inspect();
          },
        );
      });
    },
  );
});
