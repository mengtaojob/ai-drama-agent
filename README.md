# DramaForge · 本地 AI 短剧工作台

**[M3.5 导演设置、离线模型与双片对照](local/M35.md)**

**[M3 生图与动态视频使用指南](local/README.md)**

在 Apple Silicon 上通过 SD 1.5 和 AnimateDiff-Lightning 生成关键帧与动态镜头。首次安装运行 `npm ci`、`npm run models:setup`，随后用 `npm run models:check` 确认状态。执行 `npm run studio` 后，在视频预览旁打开「AI 制片」生成、合成和下载。下方 M2.5 预览仍可独立使用。

## M2.5 · 创作与动态分镜

在 macOS 上使用本地 Ollama 和离线媒体工具，从一句话创作、编辑并预览 30 秒动态分镜。工作台与 YD 分发平台独立运行。当前不提供平台派单 API。

## 打开工作台

准备 Node.js 22+、macOS 中文系统语音、本地 Ollama 和 qwen3.5:4b（下文有安装说明）。在项目根目录运行以下命令，已有依赖时可跳过安装。

```sh
npm ci
npm run studio
```

浏览器打开 [http://127.0.0.1:4716/](http://127.0.0.1:4716/)。仅监听本机，端口冲突时使用 STUDIO_PORT=4720 npm run studio。模型仅用于创作与重写。已有项目的手动编辑、配音和渲染不需要启动 Ollama。

1. 顶部项目名可切换项目，首次启动会导入《星归处》示例计划。点击「新建短剧」输入单主角、单场景创意，模型返回后检查剧本与五镜静帧。
2. 左侧可编辑片名、梗概、完整剧本、角色与场景。形象、主色、地点和光线影响程序绘制。详细文字设定主要供编剧参考，后续重写会读到修改。
3. 在时间线选择镜头，拖拽或用箭头调整顺序。每镜固定 6 秒。右侧编辑画面、对白、动作、音效和道具图标。修改后等待顶部显示“已保存”。切换顺序不会自动改写剧情。
4. 「重新生成此镜头」接受可选修改意见，候选对比中选择采用才会替换当前镜头。关闭则保留原稿。「单镜预览」只渲染所选镜头的画面和对白，可下载六秒 MP4。
5. 「生成视频预览」渲染当前版本全片。编辑后旧视频不再作为当前结果。点击导出可下载 MP4、Markdown 剧本或供 CLI 使用的计划 JSON。预览为风格化动态分镜，非写实视频。

草稿存放在 output/studio/项目ID/draft.json，渲染物按版本号存放，仅在本地保留。新保存会覆盖当前草稿；不要同时在多个窗口编辑同一个项目。工作台不依赖云端存储，清理 output 前请先备份项目。浏览器关闭不会删除已保存内容。

## 工作台回归

启动服务后，运行 npm run test:studio。在本机 Chrome 中使用真实的本地模型，新建一个《金芽》题材测试项目，验证连续保存、角色场景、排序、单镜重写、六秒预览、整集播放、三个导出接口与刷新恢复。测试会保留该项目。另有 npm test 和 npm run check 可离线执行。

## AI Drama Agent · M2

在 macOS 上把一句中文创意制作成 30 秒动态分镜。编剧使用本机 Ollama，画面由 Canvas 绘制，朗读使用 macOS say，混音、编码和解码检查使用项目内的 FFmpeg 与 FFprobe。无需模型 API 密钥、无需 YD 平台。运行时只向 127.0.0.1:11434 请求本机模型，不自动拉取模型或切换至云端。

## 一句话生成

准备 Node.js 22+、macOS 中文声音、正在运行的 Ollama 和本地 qwen3.5:4b。新机器可先通过 ollama list 检查，缺失时手动运行 ollama pull qwen3.5:4b 下载权重。首次安装依赖与下载权重需要网络。已有依赖和模型时可直接运行创作命令。

```sh
npm ci
npm run create -- '清晨，森林里的小机器人用最后一滴水救活了一株枯萎的花。'
```

终端打印本次 output/story-xxxxxx/episode.mp4 位置。每次新建目录，默认不上传生成物。模型响应可能不同。想先审剧本或对同一计划重新渲染，可分步执行。

```sh
npm run plan -- '黄昏，沙漠里的邮递员从一封旧信中找到了绿洲地图。'
# 替换为上一条命令打印的目录
npm run render -- output/story-xxxxxx/plan.json
```

重渲染直接使用计划中的故事和时间轴，不再调用模型。编辑时需注意 bible.story.shots 决定镜头动作和道具，顶层 shots 决定独白、字幕及时间。保持每镜 144 帧，共五镜。修改角色设定时同步更新引用信息。生成失败的剧本目录可以继续用于重渲染。

| 阶段 | 实现与输出 |
|---|---|
| 编剧 | writer.ts 约束中文故事与五拍结构，非法格式重试一次。director.ts 和 blocking.ts 整理动作、状态与时间，导出 script.md、bible.json、plan.json |
| 美术 | stage.ts 绘制 lead.png 和 stage.png，preview.ts 生成镜头动画和 shots.png 五镜预览 |
| 声音 | audio.ts 按镜头安排独白、环境音、音效与配乐，超窗时有限度加速。captions.vtt 使用独白窗口 |
| 交付 | render.ts 验证 720 帧 H.264、AAC、时长、非静音和完整解码，输出 qc.json 和 episode.mp4 |

首版限定单主角、单场景，支持人、猫、机器人和符号化的其他主角。七类场景为森林、海边、城市、室内、太空、山谷和沙漠。人物造型与动作来自预设，细节由文字辅助，不能逐字还原服装、复杂表演或口型。模型可能出现情节偏差，动作及道具校正仅覆盖常见词。技术质检不会判定故事质量。输入优先使用简短中文，避免复杂多人对话。

## 验证

运行 npm run check 和 npm test 即可检查类型与离线回归测试。完整生成另需运行上面的 create 命令。连接失败时检查本机 Ollama，语音超窗时缩短顶层 shots 的 line.text 并重渲染。下文仅描述仍可独立运行的 M1 固定样例。

## AI Drama Agent · M1

独立的 macOS 本地测试片项目。分镜样例已经复制到仓库内，无需启动 YD、配置模型密钥或访问网络服务。仅首次装依赖需要 npm 下载。未接入平台，未来由 HTTP 适配器提供异步任务和查询接口。

## 运行

使用 Node.js 22+、macOS 本机简体中文语音 Eddy 和系统黑体。FFmpeg、FFprobe 和 Canvas 使用 npm 锁定的本机二进制。

```sh
npm ci
npm run check
npm test
npm run render
open output/episode.mp4
```

若本机没有 Eddy，可用 say -v '?' 查看已安装语音，执行 DRAMA_VOICE=Tingting npm run render。语音缺失或超出对白窗口会停止渲染。命令从仓库根目录执行，成功后会替换 output 中同名文件。

## 处理过程

1. src/plan.ts 读取 examples/drama-episode.json，检查时间、角色、场景、状态和对白。以零起始帧编号，左闭右开。可用 npm run render -- examples/drama-episode.json 显式指定样例路径。
2. src/audio.ts 调用系统 say，用相同音色合成三句对白。电话声做频带滤波，雨声、震动、电流、开关和脉冲配乐由程序合成，无外部音乐。每帧对应 2000 个采样点。
3. src/art.ts 逐帧绘制原创二维动态分镜。画面内中文字幕与独立 VTT 共用计划窗口，字幕窗口可以比实际语音略长。所示 02:00 到 02:01 是剧情时间。
4. src/render.ts 通过管道将 RGBA 帧和 PCM 音频编码为 MP4，检查解码帧数、格式、时长、音轨能量，完整解码成功后才发布文件。

输出包括 episode.mp4、captions.vtt、shots.png、plan.json、script.md 和 qc.json。输出与临时文件不纳入 Git。测试包括第 155/156 和 253/254 帧字幕边界、时间轴空洞与重叠等异常输入。

本阶段美术、镜头动作和音效针对《一分钟来电》的五个 144 帧镜头编排。改写文本不会自动设计新画面。只验证单集制作链路，不含一句话编剧、生成式视频、自动上架或付费 API。质检覆盖技术参数，不代表剧情和视觉质量自动通过。
