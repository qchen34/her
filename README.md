# Her 项目文档（详细版）

`Her` 是一个 Web 端“陪伴型智能体”原型，目标是还原类似电影《Her》的交互体验：  
温柔人格、语音优先、非打断式半双工、可演化星云视觉、短/长期记忆与日更星系卡片。

---

## 1. 当前实现状态

### 1.1 已落地能力

- 语音链路：按住空格说话（或按钮） -> 云端 ASR -> LLM 回复 -> 云端 TTS -> 音频播放
- 回复展示：Her 文本支持打字机打印动画，可与音频并行出现
- 人格注入：支持独立 persona JSON，后端启动时加载并归一化
- 记忆系统：
  - 短期记忆：会话窗口 + 摘要 + 日卡上下文注入
  - 长期记忆：本地 JSON 持久化（事件/偏好/情绪趋势）
- 星云系统：
  - 每日主题星系（本地星系列表）
  - 每日星系卡片（可由 LLM 生成并缓存）
  - 鼠标交互、中心/伴星/潮汐桥粒子结构、30 度俯视风格
- UI 交互：
  - thinking 状态星云加速（平滑过渡）
  - 对话框左下布局、玻璃质感、历史消息透明衰减
  - 隐蔽按钮可暂停/恢复星云运动（仅停运动，不关背景）
- 主动对话策略：
  - 仅在用户至少开口过后才允许 Her 主动发起话题
  - 有空闲时间与并发锁限制，避免打扰

### 1.2 当前技术栈

- 前端：TypeScript + Vite + Canvas2D
- 后端：Node.js（ESM）+ 原生 HTTP Server
- 模型服务：
  - LLM / ASR：SiliconFlow
  - TTS：SiliconFlow 或 ElevenLabs（当前优先 ElevenLabs）

---

## 2. 快速启动

### 2.1 安装与运行

```bash
npm install
npm run dev
```

默认端口：

- Web: `http://localhost:5173`
- API: `http://localhost:3001`

### 2.2 常用脚本

- `npm run dev`：并行启动 Web + API（由 `scripts/dev.mjs` 管理）
- `npm run typecheck`：全 workspace 类型检查
- `npm run test`：运行测试（存在测试的包会执行）
- `npm run build`：workspace 构建（当前 API 为 placeholder）

---

## 3. 项目结构（按职责）

###+ 3.1 根目录

- `package.json`
  - npm workspace 根配置
  - 管理统一脚本（`dev/typecheck/test/build`）
- `tsconfig.base.json`
  - workspace 共享 TS 基础配置
- `scripts/dev.mjs`
  - 本地开发入口：并发拉起 `apps/web` 与 `apps/api`

### 3.2 应用层：`apps/`

- `apps/web/`
  - 前端应用（Vite）
- `apps/api/`
  - 后端 API 服务（Node 原生 HTTP）

### 3.3 复用层：`packages/`

- `packages/shared-types/`
  - 跨端共享类型
- `packages/core-domain/`
  - 领域层逻辑与状态机（含测试）

---

## 4. 前端详解（`apps/web`）

### 4.1 关键文件

- `apps/web/src/main.ts`
  - 应用主入口与页面构建（当前使用 `innerHTML` 组装界面）
  - 语音录制/ASR 请求/LLM 请求/TTS 播放
  - UI 状态机切换：`idle -> listening -> thinking -> speaking -> afterglow`
  - 聊天消息渲染、淡入动画、打字机动画
  - 主动话题计时器（含“必须用户先说话”门槛）
  - 隐蔽星云暂停按钮
- `apps/web/src/nebula.ts`
  - 星云引擎核心：粒子绘制、星空背景、渐变雾层、中心结构与投影
  - 心情演化接口 `evolveByMood`
  - UI 状态速度接口 `setUiStateEffect`
  - 动画暂停接口 `setAnimationPaused`
  - 视觉指令接口 `setDirectives`（由每日星系卡片驱动）
- `apps/web/src/galaxies.ts`
  - 星系资料库（mood 映射、颜色、形状、天文提示、观察角度、伴星/潮汐桥特征）

### 4.2 关键前端行为

- 空格按住录音，松开发送（编辑框聚焦时不触发）
- TTS 与文字打印并行，减少“朗读完才出字”的延迟感
- 新消息气泡淡入（约 1 秒），历史消息按年龄递减透明度
- 左下聊天区 + 右侧星系卡片 + 顶部状态信息的空间布局

---

## 5. 后端详解（`apps/api`）

### 5.1 关键文件

- `apps/api/src/server.mjs`
  - API 主入口（生产行为以此为准）
  - 加载 `.env`、persona、记忆数据
  - 提供 `/chat`、`/asr`、`/tts`、`/daily-galaxy` 等接口
- `apps/api/src/asr-adapter.mjs`
  - ASR 适配层（当前对接 SiliconFlow）
- `apps/api/src/tts-adapter.mjs`
  - TTS 适配层（SiliconFlow / ElevenLabs）
  - 支持基于 `moodTag` 和 emotion 参数调节 ElevenLabs `voice_settings`
- `apps/api/config/persona/her.gentle.v1.json`
  - 人格定义（林知遥）
- `apps/api/data/long-memory.json`
  - 长期记忆文件（可人工清空为 `{}` 以重置）
- `apps/api/data/daily-galaxy-cards.json`
  - 每日星系卡片缓存（按日期/用户/星系/mood key）

### 5.2 API 接口清单

- `GET /health`
  - 健康检查
- `GET /providers/status`
  - 查看 LLM/ASR/TTS provider 与 model 生效状态、警告项
- `GET /memory?userId=...`
  - 查看短期记忆 + 长期记忆
- `POST /chat`
  - 入参：`userText`, `userId`, `messages`, `dailyGalaxyContext`
  - 出参：`reply`, `moodTag`
- `POST /asr`
  - 入参：`audioBase64`, `mimeType`, `userId`
  - 出参：`transcript`
- `POST /tts`
  - 入参：`text`, `userId`, `moodTag`, `emotion`
  - 出参：`audioBase64`, `mimeType`
- `GET /daily-galaxy?...`
  - 返回当日星系卡片（优先缓存，支持 refresh）

---

## 6. 关键数据流

### 6.1 语音对话主链路

1. 前端录音并调用 `POST /asr`
2. 拿到 transcript 后调用 `POST /chat`
3. 拿到 reply 与 `moodTag`
4. 调用 `POST /tts` 生成语音
5. 播放音频并并行打印回复文本
6. `moodTag` 同时驱动星云情绪演化

### 6.2 记忆链路

- 短期记忆：保存在后端内存 `Map` 中，按窗口截断，定期摘要
- 长期记忆：写入 `apps/api/data/long-memory.json`
- 日卡上下文：前端生成并透传给后端，写入短期记忆，参与系统提示词

### 6.3 每日星系卡片链路

- 前端启动后请求 `/daily-galaxy`
- 后端优先读缓存，缺失时调用 LLM 生成并落盘
- 返回 `visual` 指令驱动 `nebula.ts` 渲染参数

---

## 7. 环境变量（详细）

以下变量一般放在根目录 `.env`：

### 7.1 通用

- `PORT`：API 端口（默认 `3001`）
- `PERSONA_FILE`：人格文件路径（相对 `apps/api` 运行目录）

### 7.2 SiliconFlow（LLM/ASR/TTS）

- `SILICONFLOW_API_KEY`
- `SILICONFLOW_BASE_URL`（默认 `https://api.siliconflow.cn/v1`）
- `SILICONFLOW_MODEL` / `LLM_MODEL`
- `ASR_PROVIDER`（建议 `siliconflow`）
- `ASR_MODEL`
- `TTS_PROVIDER`（可选 `siliconflow` / `elevenlabs`）
- `TTS_MODEL`
- `TTS_VOICE`

### 7.3 ElevenLabs（TTS）

- `ELEVENLABS_API_KEY`
- `ELEVENLABS_VOICE_ID`
- `ELEVENLABS_MODEL_ID`
- `ELEVENLABS_BASE_URL`
- `ELEVENLABS_STABILITY`
- `ELEVENLABS_SIMILARITY_BOOST`
- `ELEVENLABS_STYLE`
- `ELEVENLABS_SPEAKER_BOOST`
- `ELEVENLABS_OPTIMIZE_STREAMING_LATENCY`

---

## 8. 调优建议（高频）

### 8.1 语音更自然

- 优先调整 ElevenLabs 的 voice + model
- 再调 `stability/style/similarity_boost`
- 保持回复短句，减少过长句带来的“机器人朗读感”

### 8.2 语音更快

- 调高 `ELEVENLABS_OPTIMIZE_STREAMING_LATENCY`
- 缩短回复长度（系统提示词中限制句数）
- 若仍需更快，可在前端增加 `audio.playbackRate`（可后续接入）

### 8.3 UI 更稳

- 大粒子与高亮叠加不要同时拉满
- 如果设备性能一般，可降低粒子数量或减少复杂层
- 可用隐蔽按钮先暂停星云运动，降低实时绘制负载

---

## 9. 运行与排障

### 9.1 常见问题

- `EADDRINUSE: 3001`
  - 端口占用，需关闭旧进程后重启
- `/chat` 报 `fetch failed`
  - API 到上游模型网络失败或 key/base_url 配置异常
- `/tts` 有返回但无声音
  - 检查浏览器自动播放策略、音频格式、控制台错误
- ASR 失败
  - 检查录音权限、`mimeType`、模型配置是否匹配

### 9.2 推荐自检顺序

1. `GET /health`
2. `GET /providers/status`
3. `POST /asr`（最小音频）
4. `POST /chat`（最小文本）
5. `POST /tts`（最小文本）
6. 联调前端完整链路

---

## 10. 记忆重置与数据维护

- 重置长期记忆：将 `apps/api/data/long-memory.json` 清空为 `{}`  
- 重置每日星系缓存：将 `apps/api/data/daily-galaxy-cards.json` 清空为 `{}`  
- 重要：重置后建议重启 API，确保内存态与文件态一致

---

## 11. 后续可扩展方向

- 将前端从 `innerHTML` 重构为组件化（React/Vue）以提升维护性
- 加入会话回放与调试面板（状态机、请求时延、音频耗时）
- 增加更精细的主动对话策略（日内频率、静默时段、上下文触发）
- 引入端到端多模态模型作为实验分支，与级联链路 AB 对比

---

## 12. 版权与隐私说明（开发阶段）

- 当前数据默认保存在本地项目目录 JSON 文件中
- 使用第三方模型服务时，数据会按对应服务商 API 流转
- 在公开仓库前，请清理 `.env`、密钥与个人隐私内容
