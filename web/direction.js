import { esc, two } from "./app.js";

export function controls(info, status, i, saved) {
  const { image, video } = info.shots[i];
  const v = { ...image, ...video, ...video?.direction, ...saved };
  const presets = (choices, value) =>
    value && !(value in choices)
      ? { ...choices, [value]: String(value) }
      : choices;
  const options = (key, title, choices, initial) =>
    "<label>" +
    title +
    '<select data-direct="' +
    key +
    '">' +
    Object.entries(choices)
      .map(
        ([k, name]) =>
          '<option value="' +
          k +
          '" ' +
          (String(v[key] ?? initial) === k ? "selected" : "") +
          ">" +
          esc(name) +
          "</option>",
      )
      .join("") +
    "</select></label>";
  const refs = { none: "不引用" };
  info.shots.forEach((s, n) => {
    if (s.image || n < i)
      refs[n] = "镜头 " + two(n + 1) + (s.image ? "" : " · 待生成");
  });
  const q = video?.quality;
  return `<details class="direct"><summary>导演设置 · 角色、场景和动作</summary>
  <div class="directGrid">
  ${options("hero", "角色参考 · 关键帧", refs, "none")}
  ${options("method", "角色生成", { latent: "参考图重绘", ...(status.adapter ? { adapter: "IP-Adapter Plus" } : {}) }, "latent")}
  ${options("adapterScale", "IP-Adapter 参考强度", { 0.4: "低 · 自由构图", 0.63: "标准", 0.85: "高 · 保留特征" }, 0.63)}
  ${options("pose", "人体骨架 · 仅人物", { none: "关闭", ...(status.pose ? { wave: "挥手", raise: "双臂抬起", stride: "原地踏步" } : {}) }, "none")}
  ${options("multiPose", "全身人物 · 局部重绘", { false: "仅骨架", true: "关键姿态序列 · 较慢" }, false)}
  ${options("poseScale", "骨架强度", { 0.55: "柔和", 0.85: "标准", 1.15: "强约束" }, 0.85)}
  ${options("framing", "参考构图", { original: "原构图", close: "近景", reverse: "反向", detail: "下方特写" }, "original")}
  ${options("redraw", "重绘幅度（重绘模式）", presets({ 0.42: "低 · 保留外观", 0.54: "中 · 平衡", 0.74: "高 · 换姿势" }, v.redraw), 0.54)}
  ${options("scene", "场景色调 · 视频", refs, "none")}
  ${options("night", "光线", { false: "原光线", true: "冷调夜色" }, false)}
  ${options("camera", "运镜 · 图生视频", { fixed: "固定", push: "推近", pull: "拉远", left: "左移", right: "右移", up: "上摇" }, "fixed")}
  ${options("action", "动作提示", { prompt: "按提示词", reach: "伸爪触水", run: "涉水奔跑", leap: "跃起", look: "抬头" }, "prompt")}
  ${options("strength", "视频变化 · 图生视频", presets({ 0.48: "轻微", 0.56: "平衡", 0.66: "标准", 0.78: "强烈" }, v.strength), 0.66)}
  ${options("star", "星光特效", { off: "关闭", discover: "发现", lift: "托起", drift: "漂移", launch: "抛出", sky: "归空" }, "off")}
  ${options("steps", "时序权重", { 4: "Lightning · 4 步", ...(status.eight ? { 8: "Lightning · 8 步" } : {}) }, 4)}
  ${options("retry", "原帧质检", { true: "异常时重试一次", false: "只提示风险" }, true)}
  </div><p>${status.pose ? "人物骨架配合角色参考时请选择 IP-Adapter Plus。姿态文生视频会先生成引导帧，局部重绘适用于居中站立的全身人物。" : "人体骨架需要 npm run models:upgrade -- --only pose。"}先生成角色参考镜头，再重绘其他镜头。动作提示不能保证姿态。改变设置后需重新生成对应素材。${status.eight ? "" : "安装八步权重可运行 npm run models:upgrade -- --only motion。"}</p></details>
  ${q ? '<div class="audit ' + (q.passed ? "" : "aiError") + '"><b>' + (q.passed ? "原帧质检通过" : esc(q.issues.join(" · "))) + "</b>　运动 " + q.motion + "　闪烁 " + q.flicker + "　峰值变化 " + q.peakChange + (q.referenceError != null ? "　参考偏差 " + q.referenceError : "") + "　" + video.attempts.length + " 次推理 · 种子 " + video.actualSeed + "</div>" : ""}`;
}
export function readControls() {
  return Object.fromEntries(
    [...document.querySelectorAll("[data-direct]")].map((el) => [
      el.dataset.direct,
      el.value,
    ]),
  );
}
export function settings(mode, d = {}) {
  const index = (v) => (v == null || v === "none" ? undefined : Number(v));
  const pose =
    d.pose && d.pose !== "none"
      ? {
          pose: d.pose,
          multiPose: String(d.multiPose) === "true",
          poseScale: Number(d.poseScale || 0.85),
        }
      : {};
  const portrait = d.portrait && d.portrait !== "none" ? d.portrait : undefined;
  if (mode === "image")
    return {
      ...pose,
      portrait,
      adapterScale: Number(d.adapterScale || 0.63),
      hero: portrait ? undefined : index(d.hero),
      method: d.method,
      framing: d.framing,
      redraw: Number(d.redraw || 0.54),
    };
  return {
    ...pose,
    scene: index(d.scene),
    night: String(d.night) === "true",
    steps: Number(d.steps || 4),
    retry: String(d.retry) !== "false",
    direction: {
      camera: mode === "i2v" ? d.camera || "fixed" : "fixed",
      action: d.action || "prompt",
      star: d.star || "off",
      strength: Number(d.strength || 0.66),
    },
  };
}
