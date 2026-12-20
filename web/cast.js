import { $, esc, api, state } from "./app.js";
const angles = { portrait: "定妆", front: "正面", side: "侧面", back: "背面" };
export function castPanel(info, status, i, saved, base) {
  const active = saved?.portrait ?? info.shots[i].image?.portrait ?? "none";
  const cards = info.cast ?? [];
  const selected = cards.find((x) => x.id === active);
  const groups = new Map();
  for (const c of cards) {
    if (!groups.has(c.parent)) groups.set(c.parent, []);
    groups.get(c.parent).push(c);
  }
  const gallery = [...groups.values()]
    .map(
      (group) =>
        `<section><strong>${esc(group[0].name)}</strong><div class="castCards">${group.map((c) => `<button type="button" data-card="${c.id}" aria-pressed="${active === c.id}" title="${esc(c.prompt || c.name)}"><img loading="lazy" src="${base}/cast/${c.id}.png" alt="${esc(c.name)}"><span>${angles[c.angle]}${c.candidate ? " · 候选" : ""}</span></button>`).join("")}</div></section>`,
    )
    .join("");
  return `<details id="casting" class="direct"><summary>角色资产库 · ${groups.size} 个角色　${selected ? "已引用 " + esc(selected.name) + " / " + angles[selected.angle] : "未引用"}</summary>
 <input type="hidden" data-direct="portrait" value="${selected?.id ?? "none"}">
 <div class="castTools"><input id="castName" aria-label="角色名" maxlength="48" value="${esc(state.p.story.hero.name)}">
 <select aria-label="视图类型" id="angle">${Object.entries(angles)
   .map(([a, name]) => `<option value="${a}">${name}</option>`)
   .join("")}</select>
 <button type="button" id="capture" ${info.shots[i].image ? "" : "disabled"}>保存当前关键帧</button>
 <button type="button" data-card="none">取消引用</button></div>
 <p>单击图片引用到本镜，优先于导演设置里的镜头参考。选中角色时保存到该角色名下，取消引用后可新建角色。</p>
 ${gallery || "<p>生成第一张关键帧后即可保存定妆照。</p>"}
 <div class="castTools"><input id="viewPrompt" maxlength="280" placeholder="英文外观描述，不含动作或场景" aria-label="三视图描述">
 <button type="button" id="views" ${selected && status.adapter ? "" : "disabled"}>生成正侧背三视图</button></div>
 <p>${status.adapter ? "使用当前种子与参考强度，生成后请核对朝向。" : "三视图需要 IP-Adapter Plus，运行 npm run models:upgrade -- --only adapter。"}</p></details>`;
}
export function bindCast(info, i, base, job, saveForm, show) {
  const selected = $("[data-direct=portrait]");
  const parent = selected.value === "none" ? undefined : selected.value;
  document.querySelectorAll("[data-card]").forEach(
    (el) =>
      (el.onclick = async () => {
        selected.value = el.dataset.card;
        if (el.dataset.card !== "none") $("[data-direct=hero]").value = "none";
        saveForm();
        await show();
        $("#casting").open = true;
      }),
  );
  $("#capture").onclick = () =>
    job("正在保存角色…", () =>
      api(base + "/cast", {
        revision: state.p.revision,
        index: i,
        parent,
        name: $("#castName").value,
        angle: $("#angle").value,
      }),
    );
  $("#views").onclick = () =>
    job("正在本机生成三视图…", () =>
      api(base + "/views", {
        portrait: parent,
        prompt: $("#viewPrompt").value,
        seed: Math.min(2147483645, Number($("#aiSeed").value)),
        scale: Number($("[data-direct=adapterScale]").value),
      }),
    );
}
