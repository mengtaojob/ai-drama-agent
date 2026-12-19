# AI Drama Agent · M1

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
