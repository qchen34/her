// Web app bootstrap: mounts daily nebula, mock push-to-talk chat loop, and API health check.
import {
  MoodTag,
  type DailyGalaxyVisualDirectives,
  generateDailyArtworkPreset,
  getOrCreateUserId,
  mountNebula,
  resolveDateKey
} from './nebula';
import { GALAXY_CATALOG, type GalaxyProfile } from './galaxies';

type UiState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'afterglow';
type ChatRole = 'user' | 'her';
type ChatMessage = { id: number; role: ChatRole; text: string };
type ChatMessageInput = { role: ChatRole; text: string };
type SpeechSynthesisVoiceLike = SpeechSynthesisVoice;
type TtsEmotionProfile = {
  stability?: number;
  similarityBoost?: number;
  style?: number;
  speakerBoost?: boolean;
};
type DailyGalaxyCard = {
  title: string;
  subtitle: string;
  poem: string;
  realismNote?: string;
  motionHint: string;
  visual: DailyGalaxyVisualDirectives;
  createdBy: 'llm' | 'fallback';
  updatedAt: string;
};

const app = document.querySelector<HTMLDivElement>('#app');

if (!app) {
  throw new Error('App root not found');
}

app.innerHTML = `
  <main class="app-root">
    <style>
      .app-root { position: relative; min-height: 100vh; font-family: Inter, system-ui, sans-serif; color: #E7EAF0; overflow: hidden; }
      .left-panel { position: fixed; left: 2.5vw; bottom: 6vh; z-index: 3; width: min(34vw, 560px); min-width: 320px; }
      .right-panel { position: fixed; right: 2.8vw; top: 14vh; z-index: 3; width: min(30vw, 460px); min-width: 300px; text-align: left; }
      .glass-card { border-radius: 18px; backdrop-filter: blur(18px) saturate(128%); background: linear-gradient(145deg, rgba(10, 17, 36, 0.28), rgba(6, 10, 22, 0.16)); border: 1px solid rgba(140, 165, 220, 0.2); box-shadow: 0 12px 40px rgba(2, 6, 18, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.06); }
      .chat-list { max-height: 44vh; overflow: auto; margin-bottom: 10px; padding: 10px; }
      .chat-input { display: flex; align-items: center; gap: 12px; padding: 11px 12px; }
      @keyframes chatFadeInUp {
        0% { opacity: 0; transform: translateY(10px) scale(0.988); filter: blur(1.6px); }
        100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
      }
      .status-head { position: fixed; left: 50%; transform: translateX(-50%); top: 3vh; z-index: 2; padding: 10px 16px; text-align: center; }
      .talk-btn { appearance: none; border: 0; border-radius: 999px; padding: 10px 18px; background: linear-gradient(135deg, #7789ff, #9f74ff); color: #fff; font-weight: 600; cursor: pointer; }
      .nebula-toggle { position: fixed; right: 8px; bottom: 8px; z-index: 5; border: 0; width: 18px; height: 18px; border-radius: 999px; background: rgba(160, 176, 220, 0.08); color: rgba(230, 236, 255, 0.22); cursor: pointer; transition: opacity 180ms ease, transform 180ms ease, background 180ms ease; opacity: 0.08; }
      .nebula-toggle:hover { opacity: 0.46; transform: scale(1.08); background: rgba(160, 176, 220, 0.18); color: rgba(230, 236, 255, 0.6); }
      @media (max-width: 980px) {
        .left-panel { width: min(94vw, 740px); left: 3vw; right: 3vw; min-width: 0; top: auto; bottom: 2vh; transform: none; }
        .right-panel { right: 3vw; top: 10vh; width: min(94vw, 520px); min-width: 0; }
        .chat-list { max-height: 28vh; }
      }
    </style>
    <canvas id="nebula" style="position: fixed; inset: 0; width: 100%; height: 100%; display: block;"></canvas>
    <section id="celestial-labels" style="position: fixed; inset: 0; z-index: 1; pointer-events: none;"></section>
    <section class="status-head glass-card">
      <h1 style="margin: 0 0 6px; font-size: clamp(24px, 3.6vw, 34px); letter-spacing: 0.4px;">Hi There</h1>
      <p id="artwork-meta" style="margin: 0 0 6px; opacity: 0.92; font-size: 13px;"></p>
      <p id="status" style="margin: 0; opacity: 0.85; font-size: 13px;">Checking API health...</p>
    </section>
    <section class="right-panel">
      <article id="daily-galaxy-card" class="glass-card" style="padding: 14px 16px;">
        <div id="daily-galaxy-title" style="font-family: 'Avenir Next', 'Baskerville', serif; letter-spacing: 0.08em; text-transform: uppercase; font-size: 14px; opacity: 0.94;"></div>
        <div id="daily-galaxy-subtitle" style="margin-top: 3px; font-size: 11px; letter-spacing: 0.2em; opacity: 0.68; text-transform: uppercase;"></div>
        <p id="daily-galaxy-poem" style="margin: 9px 0 6px; line-height: 1.55; font-size: 14px; opacity: 0.92;"></p>
        <p id="daily-galaxy-realism" style="margin: 0 0 6px; font-size: 12px; opacity: 0.76;"></p>
        <p id="daily-galaxy-motion" style="margin: 0; font-size: 12px; opacity: 0.74;"></p>
      </article>
    </section>
    <section class="left-panel">
      <div id="chat-list" class="chat-list glass-card" style="text-align: left;"></div>
      <div class="chat-input glass-card">
        <button id="talk-btn" class="talk-btn">开始说话</button>
        <p id="chat-hint" style="margin: 0; opacity: 0.9;">按住空格说话，松开发送；也可点击按钮切换。</p>
      </div>
      <p id="asr-preview" style="margin: 8px 4px 0; font-size: 13px; opacity: 0.78; text-align: left;"></p>
    </section>
    <button id="nebula-toggle" class="nebula-toggle" aria-label="切换星云运动" title="暂停星云运动">•</button>
  </main>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#nebula');
const statusEl = document.querySelector<HTMLParagraphElement>('#status');
const artworkMetaEl = document.querySelector<HTMLParagraphElement>('#artwork-meta');
const chatListEl = document.querySelector<HTMLDivElement>('#chat-list');
const talkButtonEl = document.querySelector<HTMLButtonElement>('#talk-btn');
const chatHintEl = document.querySelector<HTMLParagraphElement>('#chat-hint');
const asrPreviewEl = document.querySelector<HTMLParagraphElement>('#asr-preview');
const celestialLabelsEl = document.querySelector<HTMLDivElement>('#celestial-labels');
const nebulaToggleEl = document.querySelector<HTMLButtonElement>('#nebula-toggle');
const dailyGalaxyTitleEl = document.querySelector<HTMLDivElement>('#daily-galaxy-title');
const dailyGalaxySubtitleEl = document.querySelector<HTMLDivElement>('#daily-galaxy-subtitle');
const dailyGalaxyPoemEl = document.querySelector<HTMLParagraphElement>('#daily-galaxy-poem');
const dailyGalaxyRealismEl = document.querySelector<HTMLParagraphElement>('#daily-galaxy-realism');
const dailyGalaxyMotionEl = document.querySelector<HTMLParagraphElement>('#daily-galaxy-motion');
const params = new URLSearchParams(window.location.search);
const dateKey = resolveDateKey(params.get('date') ?? undefined);
const userId = params.get('user') ?? getOrCreateUserId();
const preset = generateDailyArtworkPreset(dateKey, userId);
const dailyGalaxy = pickGalaxyForDay(dateKey, preset.moodTag, userId);
let nebula = canvas ? mountNebula(canvas, { preset, galaxy: dailyGalaxy }) : null;
let nebulaPaused = false;
const asrSupported = typeof window !== 'undefined' && !!window.MediaRecorder && !!navigator.mediaDevices?.getUserMedia;
let currentDailyGalaxyCard: DailyGalaxyCard | null = null;

let uiState: UiState = 'idle';
let turnIndex = 0;
const messages: ChatMessage[] = [];
let recorder: MediaRecorder | null = null;
let recorderStream: MediaStream | null = null;
let recorderChunks: BlobPart[] = [];
let hotkeyHoldActive = false;
let lastInteractionAt = Date.now();
let proactiveLock = false;
let proactiveTimer: number | null = null;
let hasUserEverStartedSpeaking = false;
let messageSeq = 0;
const animatedMessageIds = new Set<number>();

const mockUserTurns: string[] = [
  '今天有点紧绷，我脑子停不下来。',
  '其实我也有一点期待新的开始。',
  '我希望今晚能平静地睡着。',
  '刚刚想到一个有趣的点子。',
  '我在想，最近是不是成长了。'
];

if (artworkMetaEl) {
  artworkMetaEl.textContent = `${preset.dateKey} | ${dailyGalaxy.name} | ${dailyGalaxy.subtitle} | mood=${preset.moodTag}`;
}
if (celestialLabelsEl) {
  const styleByMood: Record<MoodTag, string> = {
    calm: 'rgba(206,224,255,0.58)',
    hopeful: 'rgba(188,213,255,0.62)',
    sensitive: 'rgba(205,186,255,0.6)',
    playful: 'rgba(184,240,255,0.62)',
    reflective: 'rgba(220,205,255,0.58)'
  };
  const anchor = stableDayUnit(`${dateKey}-${userId}-${dailyGalaxy.id}`);
  const x = 14 + anchor * 72;
  const y = 16 + (1 - anchor) * 22;
  celestialLabelsEl.innerHTML = `<div style="position:absolute; left:${x}%; top:${y}%; transform:translate(-50%,-50%); color:${styleByMood[preset.moodTag]}; font-family: 'Avenir Next', 'Baskerville', 'Times New Roman', serif; letter-spacing:0.16em; text-transform:uppercase; text-shadow: 0 0 14px rgba(160,190,255,0.38);">
      <div style="font-size:15px; font-weight:500;">${dailyGalaxy.name}</div>
      <div style="font-size:10px; opacity:0.72; letter-spacing:0.22em; margin-top:3px;">${dailyGalaxy.subtitle}</div>
    </div>`;
}
void hydrateDailyGalaxyCard();

function setNebulaPaused(nextPaused: boolean): void {
  if (nebulaPaused === nextPaused) {
    return;
  }
  nebulaPaused = nextPaused;
  nebula?.setAnimationPaused(nebulaPaused);
  if (nebulaToggleEl) {
    nebulaToggleEl.title = nebulaPaused ? '恢复星云运动' : '暂停星云运动';
  }
}

function pickGalaxyForDay(date: string, mood: MoodTag, uid: string): GalaxyProfile {
  const moodPool = GALAXY_CATALOG.filter((g) => g.dominantMood === mood);
  const source = moodPool.length ? moodPool : GALAXY_CATALOG;
  const unit = stableDayUnit(`${date}-${uid}-${mood}`);
  const idx = Math.floor(unit * source.length) % source.length;
  return source[idx];
}

function stableDayUnit(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash / 0xffffffff;
}

async function hydrateDailyGalaxyCard(): Promise<void> {
  const fallback: DailyGalaxyCard = {
    title: `${dailyGalaxy.name} / 今日观测`,
    subtitle: dailyGalaxy.subtitle,
    poem: '这片星云在你到来之后有了重心，外环缓慢，内核克制而明亮。',
    realismNote: dailyGalaxy.realismNotes,
    motionHint: '中心核低频脉动，气态环沿切线方向柔和回旋。',
    visual: {
      shapeDescriptor: dailyGalaxy.shapeBias,
      blackHoleVisibility: 'subtle',
      gasRatio: 0.62,
      particleRatio: 0.38,
      motionStyle: 'drift',
      palette: {
        primary: 226,
        secondary: 242,
        accent: 288,
        bgDeep: '#03070f',
        bgMid: '#111a38'
      }
    },
    createdBy: 'fallback',
    updatedAt: new Date().toISOString()
  };
  renderDailyGalaxyCard(fallback);
  try {
    const query = new URLSearchParams({
      dateKey,
      userId,
      moodTag: preset.moodTag,
      galaxyId: dailyGalaxy.id,
      galaxyName: dailyGalaxy.name,
      galaxySubtitle: dailyGalaxy.subtitle,
      galaxyReference: dailyGalaxy.realismNotes,
      galaxyViewPerspective: dailyGalaxy.viewPerspective,
      galaxyTiltDeg: String(dailyGalaxy.preferredTiltDeg)
    });
    const response = await fetch(`http://localhost:3001/daily-galaxy?${query.toString()}`);
    if (!response.ok) {
      return;
    }
    const data = await response.json();
    if (data?.ok && data?.card) {
      renderDailyGalaxyCard(data.card as DailyGalaxyCard);
    }
  } catch {
    // Use fallback card when backend is unavailable.
  }
}

function renderDailyGalaxyCard(card: DailyGalaxyCard): void {
  const normalized: DailyGalaxyCard = {
    ...card,
    visual: {
      shapeDescriptor: card.visual?.shapeDescriptor ?? dailyGalaxy.shapeBias,
      blackHoleVisibility: card.visual?.blackHoleVisibility ?? 'subtle',
      gasRatio: card.visual?.gasRatio ?? 0.62,
      particleRatio: card.visual?.particleRatio ?? 0.38,
      motionStyle: card.visual?.motionStyle ?? 'drift',
      palette: {
        primary: card.visual?.palette?.primary ?? 226,
        secondary: card.visual?.palette?.secondary ?? 242,
        accent: card.visual?.palette?.accent ?? 288,
        bgDeep: card.visual?.palette?.bgDeep ?? '#03070f',
        bgMid: card.visual?.palette?.bgMid ?? '#111a38'
      },
      viewTiltDeg: card.visual?.viewTiltDeg ?? dailyGalaxy.preferredTiltDeg
    }
  };
  currentDailyGalaxyCard = normalized;
  nebula?.setDirectives(normalized.visual);
  if (dailyGalaxyTitleEl) {
    dailyGalaxyTitleEl.textContent = normalized.title;
  }
  if (dailyGalaxySubtitleEl) {
    dailyGalaxySubtitleEl.textContent = normalized.subtitle;
  }
  if (dailyGalaxyPoemEl) {
    dailyGalaxyPoemEl.textContent = normalized.poem;
  }
  if (dailyGalaxyRealismEl) {
    dailyGalaxyRealismEl.textContent = normalized.realismNote ? `Astronomy Note · ${normalized.realismNote}` : '';
  }
  if (dailyGalaxyMotionEl) {
    dailyGalaxyMotionEl.textContent = `${normalized.motionHint} · core=${normalized.visual.blackHoleVisibility ?? 'subtle'} · gas=${Math.round((normalized.visual.gasRatio ?? 0.6) * 100)}%`;
  }
}

function buildDailyGalaxyContext(card: DailyGalaxyCard | null): string {
  if (!card) {
    return '';
  }
  return [
    `今日星系卡片：${card.title} / ${card.subtitle}`,
    `诗性描述：${card.poem}`,
    card.realismNote ? `天文细节：${card.realismNote}` : '',
    `观察视角：${dailyGalaxy.viewPerspective}（倾角约 ${dailyGalaxy.preferredTiltDeg}°）`,
    `动态提示：${card.motionHint}`,
    `视觉定义：shape=${card.visual.shapeDescriptor ?? 'spiral'}, blackHole=${card.visual.blackHoleVisibility ?? 'subtle'}, gas=${card.visual.gasRatio ?? 0.62}, particle=${card.visual.particleRatio ?? 0.38}, motion=${card.visual.motionStyle ?? 'drift'}, tilt=${card.visual.viewTiltDeg ?? dailyGalaxy.preferredTiltDeg}`
  ].join('；');
}

if (!asrSupported && asrPreviewEl) {
  asrPreviewEl.textContent = '当前浏览器不支持云端ASR录音链路，将使用 mock 输入。建议使用 Chrome。';
}

function mapMoodToTtsEmotion(moodTag: MoodTag): TtsEmotionProfile {
  const table: Record<MoodTag, TtsEmotionProfile> = {
    calm: { stability: 0.58, similarityBoost: 0.8, style: 0.2, speakerBoost: true },
    hopeful: { stability: 0.5, similarityBoost: 0.78, style: 0.36, speakerBoost: true },
    sensitive: { stability: 0.64, similarityBoost: 0.82, style: 0.16, speakerBoost: false },
    playful: { stability: 0.46, similarityBoost: 0.76, style: 0.44, speakerBoost: true },
    reflective: { stability: 0.62, similarityBoost: 0.8, style: 0.22, speakerBoost: true }
  };
  return table[moodTag] ?? table.calm;
}

async function requestTtsAudio(
  text: string,
  moodTag: MoodTag
): Promise<{ ok: boolean; audioUrl?: string; message?: string }> {
  try {
    const emotion = mapMoodToTtsEmotion(moodTag);
    const response = await fetch('http://localhost:3001/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, userId, moodTag, emotion })
    });
    if (!response.ok) {
      return { ok: false, message: `TTS HTTP ${response.status}` };
    }
    const data = await response.json();
    if (!data?.ok || !data?.audioBase64) {
      return { ok: false, message: data?.message ?? 'TTS adapter fallback' };
    }
    const mime = typeof data.mimeType === 'string' ? data.mimeType : 'audio/mpeg';
    return { ok: true, audioUrl: `data:${mime};base64,${data.audioBase64}` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

function playAudioUrl(audioUrl: string): Promise<'ok' | 'failed'> {
  return new Promise((resolve) => {
    try {
      const audio = new Audio(audioUrl);
      let settled = false;
      const done = (status: 'ok' | 'failed') => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(status);
      };
      const timer = window.setTimeout(() => done('failed'), 15000);
      audio.onended = () => {
        window.clearTimeout(timer);
        done('ok');
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        done('failed');
      };
      void audio.play().catch(() => done('failed'));
    } catch {
      resolve('failed');
    }
  });
}

function setUiState(next: UiState): void {
  uiState = next;
  nebula?.setUiStateEffect(next);
  if (!talkButtonEl || !chatHintEl) {
    return;
  }

  if (next === 'listening') {
    talkButtonEl.textContent = '停止说话';
    talkButtonEl.style.background = 'linear-gradient(135deg, #ff7b92, #ff639e)';
    chatHintEl.textContent = '正在倾听你...再次点击即可结束并发送。';
    if (asrPreviewEl) {
      asrPreviewEl.textContent = '识别中...';
    }
    return;
  }

  talkButtonEl.textContent = '开始说话';
  talkButtonEl.style.background = 'linear-gradient(135deg, #7789ff, #9f74ff)';
  if (next === 'thinking') {
    chatHintEl.textContent = 'Her 正在思考回应...';
  } else if (next === 'speaking') {
    chatHintEl.textContent = 'Her 正在回应你。';
  } else if (next === 'afterglow') {
    chatHintEl.textContent = '回应完成，星云正在微微回响。';
  } else {
    chatHintEl.textContent = '按住空格说话，松开发送；也可点击按钮切换。';
    if (asrPreviewEl) {
      asrPreviewEl.textContent = '';
    }
  }
}

function renderMessages(): void {
  while (messages.length > 8) {
    messages.shift();
  }
  if (!chatListEl) {
    return;
  }

  chatListEl.innerHTML = messages
    .map((item, index) => {
      const align = item.role === 'user' ? 'right' : 'left';
      const bg = item.role === 'user' ? 'rgba(132,154,255,0.16)' : 'rgba(177,132,255,0.16)';
      const label = item.role === 'user' ? '你' : 'Her';
      const ageFactor = (index + 1) / Math.max(messages.length, 1);
      const opacity = 0.36 + ageFactor * 0.64;
      const isNewest = index === messages.length - 1;
      const shouldAnimate = isNewest && !animatedMessageIds.has(item.id);
      const bubbleAnim = shouldAnimate ? 'animation: chatFadeInUp 1000ms cubic-bezier(0.22,0.61,0.36,1) both;' : '';
      if (shouldAnimate) {
        animatedMessageIds.add(item.id);
      }
      return `<p style="margin: 6px 0; text-align: ${align}; opacity: ${opacity.toFixed(3)};"><span style="display: inline-block; max-width: 92%; padding: 9px 13px; border-radius: 12px; background: ${bg}; border:1px solid rgba(220,231,255,0.18); box-shadow: inset 0 1px 0 rgba(255,255,255,0.06); ${bubbleAnim}">${label}：${item.text}</span></p>`;
    })
    .join('');
  chatListEl.scrollTop = chatListEl.scrollHeight;
}

function appendMessage(message: ChatMessageInput): number {
  const id = messageSeq + 1;
  messageSeq += 1;
  messages.push({ id, role: message.role, text: message.text });
  renderMessages();
  return id;
}

function updateMessageText(messageId: number, nextText: string): void {
  const target = messages.find((m) => m.id === messageId);
  if (!target) {
    return;
  }
  target.text = nextText;
  renderMessages();
}

function pushMessage(message: ChatMessageInput): void {
  appendMessage(message);
}

async function typewriteHerMessage(text: string): Promise<void> {
  const fullText = text.trim();
  if (!fullText) {
    appendMessage({ role: 'her', text: '' });
    return;
  }
  const id = appendMessage({ role: 'her', text: '' });
  const chars = Array.from(fullText);
  let current = '';
  for (let i = 0; i < chars.length; i += 1) {
    current += chars[i];
    updateMessageText(id, current);
    const ch = chars[i];
    const delay = /[，。！？,.!?]/.test(ch) ? 52 : 24;
    await new Promise((resolve) => window.setTimeout(resolve, delay));
  }
}

function getNextMockUserText(): string {
  const turn = mockUserTurns[turnIndex % mockUserTurns.length];
  turnIndex += 1;
  return turn;
}

async function requestHerReply(userText: string): Promise<{ reply: string; moodTag: MoodTag }> {
  const response = await fetch('http://localhost:3001/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userText,
      userId,
      messages,
      dailyGalaxyContext: buildDailyGalaxyContext(currentDailyGalaxyCard)
    })
  });
  if (!response.ok) {
    const fail = await response.text();
    throw new Error(`chat failed: ${response.status} ${fail}`);
  }
  const data = await response.json();
  return {
    reply: typeof data.reply === 'string' ? data.reply : '我在听你说。',
    moodTag: (data.moodTag as MoodTag) ?? 'calm'
  };
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function requestAsrTranscript(blob: Blob): Promise<string | null> {
  try {
    const audioBase64 = await blobToBase64(blob);
    const response = await fetch('http://localhost:3001/asr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64,
        mimeType: blob.type || 'audio/webm',
        userId
      })
    });
    if (!response.ok) {
      return null;
    }
    const data = await response.json();
    if (data?.ok && typeof data.transcript === 'string' && data.transcript.trim()) {
      return data.transcript.trim();
    }
    return null;
  } catch {
    return null;
  }
}

async function startCloudAsrRecording(): Promise<boolean> {
  if (!asrSupported) {
    return false;
  }
  try {
    recorderStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorderChunks = [];
    recorder = new MediaRecorder(recorderStream, { mimeType: 'audio/webm' });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recorderChunks.push(event.data);
      }
      if (asrPreviewEl) {
        asrPreviewEl.textContent = '录音中...';
      }
    };
    recorder.start(200);
    return true;
  } catch {
    return false;
  }
}

async function stopCloudAsrRecording(): Promise<string | null> {
  if (!recorder) {
    return null;
  }

  const localRecorder = recorder;
  const localStream = recorderStream;
  const chunks = recorderChunks;

  return new Promise((resolve) => {
    localRecorder.onstop = async () => {
      try {
        const blob = new Blob(chunks, { type: localRecorder.mimeType || 'audio/webm' });
        const transcript = await requestAsrTranscript(blob);
        resolve(transcript);
      } catch {
        resolve(null);
      } finally {
        if (localStream) {
          localStream.getTracks().forEach((t) => t.stop());
        }
        recorder = null;
        recorderStream = null;
        recorderChunks = [];
      }
    };
    try {
      localRecorder.stop();
    } catch {
      resolve(null);
    }
  });
}

async function runSpeechRound(userText?: string): Promise<void> {
  lastInteractionAt = Date.now();
  const finalText = userText?.trim() ? userText.trim() : getNextMockUserText();
  if (!userText?.trim() && asrPreviewEl) {
    asrPreviewEl.textContent = 'ASR未识别到清晰语音，已回退到 mock 文本。';
  }
  pushMessage({ role: 'user', text: finalText });
  if (asrPreviewEl) {
    asrPreviewEl.textContent = '';
  }
  setUiState('thinking');
  try {
    const { reply, moodTag } = await requestHerReply(finalText);
    nebula?.evolveByMood(moodTag);
    setUiState('speaking');
    const ttsResult = await requestTtsAudio(reply, moodTag);
    let speakStatus: 'ok' | 'failed' = 'failed';
    const typewriteTask = typewriteHerMessage(reply);

    if (ttsResult.ok && ttsResult.audioUrl) {
      const playStatus = await playAudioUrl(ttsResult.audioUrl);
      speakStatus = playStatus === 'ok' ? 'ok' : 'failed';
      if (playStatus === 'failed' && chatHintEl) {
        chatHintEl.textContent = '外部TTS播放失败，当前不再回退浏览器语音。';
      }
    }
    await typewriteTask;

    if (speakStatus === 'failed' && chatHintEl) {
      chatHintEl.textContent = '语音播报失败，已自动降级为文本显示。';
    }
  } catch (error) {
    await typewriteHerMessage({
      role: 'her',
      text: `我还在这儿，不过我暂时连不上模型服务：${String(error)}`
    }.text);
    nebula?.evolveByMood('calm');
    setUiState('speaking');
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
  setUiState('afterglow');
  await new Promise((resolve) => setTimeout(resolve, 500));
  setUiState('idle');
}

async function runProactiveRound(): Promise<void> {
  if (uiState !== 'idle' && uiState !== 'afterglow') {
    return;
  }
  proactiveLock = true;
  lastInteractionAt = Date.now();
  setUiState('thinking');
  try {
    const seed =
      '请你主动发起一个温柔、具体、可继续聊下去的话题，像熟悉我的朋友那样，自然一点，不要提你是AI。';
    const { reply, moodTag } = await requestHerReply(seed);
    nebula?.evolveByMood(moodTag);
    setUiState('speaking');
    const ttsResult = await requestTtsAudio(reply, moodTag);
    const typewriteTask = typewriteHerMessage(reply);
    if (ttsResult.ok && ttsResult.audioUrl) {
      await playAudioUrl(ttsResult.audioUrl);
    }
    await typewriteTask;
  } catch {
    // Silent fail: proactive turn should not interrupt user flow.
  }
  setUiState('afterglow');
  await new Promise((resolve) => setTimeout(resolve, 450));
  setUiState('idle');
  proactiveLock = false;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }
  return target.isContentEditable;
}

function beginListeningRound(): void {
  if (uiState === 'thinking' || uiState === 'speaking' || uiState === 'listening') {
    return;
  }
  if (uiState !== 'idle' && uiState !== 'afterglow') {
    return;
  }
  hasUserEverStartedSpeaking = true;
  lastInteractionAt = Date.now();
  setUiState('listening');
  void (async () => {
    const started = await startCloudAsrRecording();
    if (!started && asrPreviewEl) {
      asrPreviewEl.textContent = '云端ASR录音启动失败，将回退到 mock 输入。';
    }
  })();
  if (asrPreviewEl && asrSupported) {
    asrPreviewEl.textContent = '录音中...';
  }
}

function finishListeningRound(): void {
  if (uiState !== 'listening') {
    return;
  }
  void (async () => {
    const transcript = await stopCloudAsrRecording();
    void runSpeechRound(transcript ?? undefined);
  })();
}

if (talkButtonEl) {
  talkButtonEl.addEventListener('click', () => {
    lastInteractionAt = Date.now();
    if (uiState === 'listening') {
      finishListeningRound();
      return;
    }
    beginListeningRound();
  });
}

if (nebulaToggleEl) {
  nebulaToggleEl.addEventListener('click', () => {
    setNebulaPaused(!nebulaPaused);
  });
}

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space') {
    return;
  }
  if (event.repeat || hotkeyHoldActive) {
    return;
  }
  if (isEditableTarget(event.target)) {
    return;
  }
  if (uiState !== 'idle' && uiState !== 'afterglow') {
    return;
  }
  event.preventDefault();
  lastInteractionAt = Date.now();
  hotkeyHoldActive = true;
  beginListeningRound();
});

window.addEventListener('keyup', (event) => {
  if (event.code !== 'Space') {
    return;
  }
  if (!hotkeyHoldActive) {
    return;
  }
  if (isEditableTarget(event.target)) {
    hotkeyHoldActive = false;
    return;
  }
  event.preventDefault();
  hotkeyHoldActive = false;
  finishListeningRound();
});

async function checkHealth() {
  try {
    const response = await fetch('http://localhost:3001/health');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (statusEl) {
      statusEl.textContent = `API: ${data.status} (${data.service})`;
    }
  } catch (error) {
    if (statusEl) {
      statusEl.textContent = `API unavailable: ${String(error)}`;
    }
  }
}

checkHealth();

proactiveTimer = window.setInterval(() => {
  if (!hasUserEverStartedSpeaking) {
    return;
  }
  const idleMs = Date.now() - lastInteractionAt;
  if (proactiveLock) {
    return;
  }
  if (messages.length >= 8) {
    return;
  }
  if (idleMs < 90000) {
    return;
  }
  if (uiState !== 'idle' && uiState !== 'afterglow') {
    return;
  }
  void runProactiveRound();
}, 12000);

window.addEventListener('beforeunload', () => {
  if (proactiveTimer !== null) {
    window.clearInterval(proactiveTimer);
  }
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  nebula?.dispose();
});
