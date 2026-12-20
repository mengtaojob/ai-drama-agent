import { esc } from "./app.js";
const labels = {
  subject: "主体",
  identity: "角色",
  anatomy: "肢体",
  action: "动作",
  scene: "场景",
};
const status = { ok: "未见异常", risk: "需复核", unknown: "不确定" };
export function reviewPanel(review, url) {
  const text = review
    ? Object.entries(labels)
        .filter(([k]) => review[k])
        .map(([k, v]) => v + " · " + status[review[k]])
        .join("　")
    : "仅使用本机 Ollama · Qwen3.5 4B";
  return `<section class="audit"><button type="button" id="review">${review ? "重新检查" : "视觉质检"}</button>　${esc(text)}
 ${review ? `<p class="${review.status === "ok" ? "" : "aiError"}">${esc(review.reason)}</p>` : ""}
 <details><summary>检查四帧样本 · 模型可能漏判，请复核肢体和动作</summary><img style="width:100%" src="${url}" alt="镜头四帧"></details></section>`;
}
