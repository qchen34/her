Her 风格陪伴智能体（Web + 半双工）实施计划

目标定义





第一版聚焦 4 个核心体验：





用户完整说一句话不中断（不抢话、不打断）。



每句都有及时回应（文本 + 语音）。



语音风格温柔、稳定、低延迟。



无面孔的“星云”UI随倾听/回应/情绪动态变化。

产品形态与交互流





主要界面：





中央星云体（主视觉）。



底部按住说话或自动语音输入区（半双工建议先按句结束触发）。



对话记录区（可折叠）。



状态机（驱动 UI 与音频）：





idle（待机）



listening（倾听中）



thinking（理解中）



speaking（回应中）



afterglow（回应后情绪余韵）

flowchart LR
userInput[UserSpeechInput] --> asr[ASR转写]
asr --> nlu[意图与情绪分析]
nlu --> llm[对话生成]
llm --> tts[TTS温柔语音]
llm --> emotionMap[情绪参数映射]
tts --> audioPlayer[前端播放]
emotionMap --> nebulaRenderer[星云渲染器]
audioPlayer --> nebulaRenderer
stateMachine[对话状态机] --> nebulaRenderer

技术架构（MVP）





语言与运行时：





全栈统一 TypeScript（前端 React + Vite，后端 Node.js）。



前端（Web）：





Web Audio API：输入音量包络、输出语音能量驱动星云。



WebGL（Three.js）或 Canvas2D：渲染星云粒子/噪声场。



后端（Node.js）：





语音转写（ASR）。



LLM 对话编排（人格、语气、上下文记忆），采用 SiliconFlow 的 OpenAI 兼容 API。



语音合成（TTS）并返回可流式播放音频。



数据层：





会话上下文（短期 memory + 摘要 memory）。



长期记忆（用户偏好、关系事件、长期情绪趋势）。



人格卡（固定语气、价值倾向、陪伴方式、禁忌边界）。



情绪轨迹（时间序列：valence/arousal/dominance）。

核心模块拆分





conversation-orchestrator





输入：转写文本 + 会话上下文 + 最近情绪状态。



输出：回应文本 + 语气标签 + UI 情绪参数。



memory-engine





负责短期窗口、长期记忆提取、摘要回写与冲突消解（避免“失忆”与人设漂移）。



voice-engine





统一 ASR/TTS 调用，标准化错误重试与延迟指标。



nebula-engine





把状态机与情绪参数映射到视觉参数：颜色、扩散、脉冲频率、粒子密度。



safety-layer





温和边界策略（高风险话题兜底、危机话术升级、免责声明）。

情绪映射设计（星云表达）





建议使用二维主参数：





valence（正负情绪）决定色相与亮度倾向。



arousal（激活度）决定脉冲速度、扰动幅度。



映射示例：





平静关怀：低频脉冲、柔和暖色、轻微扩散。



兴奋共鸣：更快脉冲、亮度上升、粒子外扩。



悲伤陪伴：低亮度高流动、边缘雾化、慢速回弹。

每日粒子艺术生成（新增）





目标：





每天进入应用时，Her 都有一个“今日作品”（TodayArtwork），同一天内稳定一致，次日自动变化。



今日作品不仅是装饰，而是 Her 当天情绪与陪伴状态的可视化表达。



生成机制（MVP）：





dateSeed：以 YYYY-MM-DD + userId 作为稳定种子，保证同一天可复现。



emotionSeed：由当日基线情绪（memory 轨迹 + 当日首次对话情绪）映射为参数组。



shapeGrammar：使用粒子场语法生成形态（环形、带状、云团、双核、流涌等）。



motionProfile：给每种形态分配呼吸节奏、扰动频率、回弹速度。



参数映射：





valence -> 主色倾向与亮度包络。



arousal -> 粒子速度、脉冲速率、噪声频率。



stability（来自近期情绪波动）-> 形态稳定度与边界清晰度。



与 LLM 的关系：





LLM 输出 todayMoodTag（如 calm/hopeful/sensitive/playful）与简短“今日心情文案”。



渲染层只接收结构化参数，不让 LLM 直接生成图形代码，保证性能与稳定。



持久化：





保存 todayArtworkPreset，包括种子、参数、版本号、生成时间。



支持“回看历史作品”作为后续扩展（MVP 先不开放 UI）。

语音与对话体验策略





保障“不打断”：





半双工中以“句末停顿 + 手动结束”触发回应。



说话期间仅用视觉反馈，不插入语音。



保障“每句有回应”：





每次用户输入至少生成一句确认式回应（先共情再内容）。



超时策略：若模型延迟过高，先给短语音占位（如“我在听，我在想”）。



温柔声音一致性：





固定 voice persona 参数（语速、停连、音高范围）。



引入语气模板，避免风格漂移。



人格与陪伴一致性：





第一版仅启用 1 种人格：温柔共情型（先情绪承接，再轻建议）。



每次生成前注入人格卡 + 记忆摘要，确保跨会话连续性。

UI 风格探索（暗色优先）





建议你先从这些站点找“暗色、抽象、流体、星云/粒子”方向参考：





Awwwards



Godly



Dark Design



Land-book



Codrops



Lusion（偏品牌实验风，可提取动效语言）



推荐搜索关键词：





dark immersive ui



nebula particle interface



ambient gradient noise ui



audio reactive webgl



glassmorphism dark minimal

分阶段里程碑





Milestone 1（1-2 周）：可用闭环





语音输入 -> ASR -> LLM -> TTS -> 播放打通。



基础状态机 + 简易星云动画。



Milestone 2（1 周）：体验成型





情绪识别与星云联动。



温柔人格提示词 + 每句回应策略。



每日粒子作品生成（同日稳定、次日变化）。



Milestone 3（1 周）：稳定与安全





错误恢复、延迟优化、日志指标。



安全策略与敏感场景兜底。

验收标准（MVP）





交互：连续 20 轮对话中，用户发言期间 0 次抢话。



响应：95% 轮次在目标时延内返回语音（如 <= 2.5s，按供应商能力调整）。



体验：星云在 5 类情绪样本下有可辨识差异。



每日作品：连续 7 天作品形态不重复；同一天多次进入保持一致。



稳定：网络波动场景下自动重试且会话不中断。

风险与预案





语音 API 延迟高：





采用分段播放与短句优先策略。



情绪识别不稳定：





融合文本情绪 + 声学特征，提供平滑滤波。



Web 音频兼容性：





优先 Chromium 浏览器，Safari 降级方案（Canvas + 非流式播放）。

