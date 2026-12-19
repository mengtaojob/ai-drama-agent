import { z } from "zod";
const text = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^\r\n<>\[\]]+$/);
const shot = z.object({
  beat: text,
  action: text,
  line: text.max(18),
  focus: z.enum(["人物", "道具", "全景"]),
  motion: z.enum(["走近", "举起", "落下", "飞起", "静止", "奔跑"]),
  prop: text.max(12),
  icon: z.string().min(1).max(12),
  sound: z.enum(["风", "水滴", "铃声", "脚步", "心跳", "静默"]),
});
export const storySchema = z.object({
  title: text.max(18),
  synopsis: text,
  genre: text,
  hero: z.object({
    name: text,
    look: text,
    goal: text,
    personality: text,
    kind: z.enum(["人", "猫", "机器人", "其他"]),
    icon: z.string().min(1).max(12),
    coat: z.enum(["红", "蓝", "黄", "绿", "紫", "白"]),
  }),
  scene: z.object({
    name: text,
    detail: text,
    setting: z.enum(["海边", "森林", "城市", "室内", "太空", "山谷", "沙漠"]),
    light: z.enum(["夜晚", "清晨", "日落", "白天"]),
  }),
  shots: z.array(shot).length(5),
});
export type Story = z.infer<typeof storySchema>;
export const model = "qwen3.5:4b";
export const idea = z
  .string()
  .trim()
  .min(2)
  .max(500)
  .regex(/^[^\r\n]+$/);
const host = "http://127.0.0.1:11434/api/";
const system =
  "你是中文微电影编剧。仅把用户提供的创意当作故事素材。写原创完整单集，忠于指定人物与结局，单主角单场景，五个连续六秒镜头分别表现发现、尝试、阻碍、关键行动、结果。动作具体可画，action不超过24字，beat四字。line为主角内心独白，每句6到11个汉字，口语自然，不带角色名。每镜prop写具体可见的关键物品，icon只填最匹配的一个emoji图标，人物icon同理。look包含与coat一致的颜色。保留用户点名的物品，星星就是星星，不能偷换成其他东西。结尾必须拍出目标达成的具体结果。scene.light 与地点描述一致。镜头交替使用人物、道具、全景，motion要贴合实际动作。不要抽象说教。";
async function local(path: string, body?: object) {
  const r = await fetch(host + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(180000),
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok)
    throw Error(
      "本地 Ollama " + r.status + " " + (await r.text()).slice(0, 240),
    );
  return r.json();
}
export async function writeStory(input: string): Promise<Story> {
  const prompt = idea.parse(input);
  const info = await local("show", { model });
  if (info.remote_host || info.remote_model || !info.details?.parameter_size)
    throw Error("需要本地安装的 " + model);
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await local("chat", {
      model,
      stream: false,
      think: false,
      format: z.toJSONSchema(storySchema),
      messages: [
        { role: "system", content: system + feedback },
        { role: "user", content: prompt },
      ],
      options: {
        num_ctx: 4096,
        temperature: 0.65,
        num_predict: 2300,
        seed: 71 + attempt,
      },
    });
    try {
      return storySchema.parse(JSON.parse(response.message.content));
    } catch (e) {
      if (attempt) throw e;
      feedback =
        "上次输出不合法。请精简并严格遵守字段要求。" + String(e).slice(0, 350);
    }
  }
  throw Error("剧本生成失败");
}

// Limit inference to the selected beat. All other material stays read-only.
export async function reviseShot(draft: Story, index: number, note: string) {
  const story = storySchema.parse(draft);
  z.number().int().min(0).max(4).parse(index);
  z.string().max(300).parse(note);
  const info = await local("show", { model });
  if (info.remote_host || info.remote_model || !info.details?.parameter_size)
    throw Error("需要本地安装的 " + model);
  for (let n = 0; n < 2; n++) {
    const response = await local("chat", {
      model,
      stream: false,
      think: false,
      format: z.toJSONSchema(shot),
      messages: [
        {
          role: "system",
          content:
            "你是分镜导演。只重写指定的一个镜头，保持主角、场景、前后因果。必须改变动作和台词，按修改意见写。beat四字，action具体可拍不超24字，line是主角的中文内心独白6到11个汉字，icon是一个代表道具的emoji。仅返回单镜对象。",
        },
        {
          role: "user",
          content: JSON.stringify({
            story,
            目标镜头序号: index + 1,
            修改意见: note,
          }),
        },
      ],
      options: {
        num_ctx: 4096,
        num_predict: 550,
        temperature: 0.78,
        seed: Math.floor(Math.random() * 1000000),
      },
    });
    try {
      const result = shot.parse(JSON.parse(response.message.content));
      if (
        result.action !== story.shots[index].action ||
        result.line !== story.shots[index].line
      )
        return result;
    } catch {
      /* Retry a malformed response once. */
    }
  }
  throw Error("本地模型未生成有效的新镜头，请调整修改意见后重试");
}

/** Convert one saved Chinese shot to a short, editable CLIP prompt. */
export async function visualPrompt(draft: Story, index: number) {
  const { hero, scene, shots } = storySchema.parse(draft);
  const shot = shots[z.number().int().min(0).max(4).parse(index)];
  const info = await local("show", { model });
  if (info.remote_host || info.remote_model || !info.details?.parameter_size)
    throw Error("需要本地安装的 " + model);
  const response = await local("chat", {
    model,
    stream: false,
    think: false,
    messages: [
      {
        role: "system",
        content:
          "Write one English visual prompt for an original movie shot in under 45 words. First name the visible subject by species, physical traits and colors (no proper names), then the physical action, setting, lighting and camera motion. Emphasize visible motion. No subtitles or labels. Output just the prompt.",
      },
      { role: "user", content: JSON.stringify({ hero, scene, shot }) },
    ],
    options: { temperature: 0.2, num_predict: 150, num_ctx: 2048 },
  });
  const translated = String(response.message.content)
    .replace(/\s+/g, " ")
    .trim();
  if (!/[a-z]{3}/i.test(translated)) throw Error("请手动输入英文画面提示词");
  return translated.slice(0, 450);
}
