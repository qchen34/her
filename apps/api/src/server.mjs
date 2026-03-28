// API entry for local development. Exposes /health and /chat (SiliconFlow-backed text response).
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { synthesizeSpeech } from './tts-adapter.mjs';
import { transcribeSpeech } from './asr-adapter.mjs';

function loadDotEnv() {
  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '..', '.env'),
    resolve(process.cwd(), '..', '..', '.env')
  ];

  for (const envPath of candidates) {
    if (!existsSync(envPath)) {
      continue;
    }
    const content = readFileSync(envPath, 'utf-8');
    for (const rawLine of content.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) {
        continue;
      }
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) {
        continue;
      }
      const key = line.slice(0, eqIndex).trim();
      const value = line.slice(eqIndex + 1).trim();
      process.env[key] = value;
    }
    return;
  }
}

loadDotEnv();

const PORT = Number(process.env.PORT ?? 3001);
const SILICONFLOW_API_KEY = process.env.SILICONFLOW_API_KEY ?? '';
const SILICONFLOW_BASE_URL = (process.env.SILICONFLOW_BASE_URL ?? 'https://api.siliconflow.cn/v1').replace(
  /\/chat\/completions\/?$/,
  ''
);
const SILICONFLOW_MODEL = process.env.SILICONFLOW_MODEL ?? process.env.LLM_MODEL ?? 'Qwen/Qwen2.5-7B-Instruct';
const SHORT_MEMORY_WINDOW = Number(process.env.SHORT_MEMORY_WINDOW ?? 8);
const LONG_MEMORY_LIMIT = Number(process.env.LONG_MEMORY_LIMIT ?? 60);
const LONG_MEMORY_RETRIEVE_TOPK = Number(process.env.LONG_MEMORY_RETRIEVE_TOPK ?? 4);
const LONG_MEMORY_MIN_SCORE = Number(process.env.LONG_MEMORY_MIN_SCORE ?? 0.12);

const PERSONA_FILE = process.env.PERSONA_FILE ?? 'config/persona/her.gentle.v1.json';
const PERSONA_PATH = resolve(process.cwd(), PERSONA_FILE);
const PERSONA_PATH_FALLBACK = resolve(process.cwd(), '..', '..', 'apps', 'api', 'config', 'persona', 'her.gentle.v1.json');

function normalizePersonaCard(parsed) {
  const fallback = {
    id: 'her.gentle.fallback',
    name: 'Her',
    style: 'gentle_companion',
    toneGuide: '温柔、稳定、不过度说教，先共情再给轻量建议',
    principles: ['不打断', '每句有回应', '优先情绪承接', '避免冗长说理'],
    responseRules: { maxSentences: 2, language: 'zh-CN', lengthHint: '简洁自然' },
    safetyRules: ['避免危险行为指引', '高风险话题先安抚并建议求助真实支持系统'],
    promptTemplate: '你是Her，一位温柔长期陪伴者。'
  };
  if (!parsed || typeof parsed !== 'object') {
    return fallback;
  }

  if (parsed.promptTemplate && parsed.principles && parsed.responseRules) {
    return {
      ...fallback,
      ...parsed,
      principles: Array.isArray(parsed.principles) ? parsed.principles : fallback.principles,
      responseRules: parsed.responseRules ?? fallback.responseRules
    };
  }

  const nestedName = parsed?.basic_profile?.name_candidates?.[0];
  const name = typeof nestedName === 'string' && nestedName.trim() ? nestedName : fallback.name;
  const style = parsed?.product_positioning?.label ?? parsed?.role_definition?.core_statement ?? fallback.style;
  const communicationPrinciples = Array.isArray(parsed?.communication_style?.principles)
    ? parsed.communication_style.principles
    : [];
  const designPrinciples = Array.isArray(parsed?.design_principles?.core) ? parsed.design_principles.core : [];
  const principles = [...communicationPrinciples, ...designPrinciples, ...fallback.principles].slice(0, 8);
  const toneGuide = [
    parsed?.role_definition?.core_statement,
    parsed?.personality?.core_conflict,
    parsed?.communication_style?.example?.good
  ]
    .filter(Boolean)
    .join('；');
  const warning = parsed?.design_principles?.warning;
  const safetyRules = [
    '避免危险行为指引',
    '高风险话题先安抚并建议求助真实支持系统',
    typeof warning === 'string' ? warning : '',
    ...(Array.isArray(parsed?.relationship_definition?.not_type) ? parsed.relationship_definition.not_type : []).map(
      (v) => `不要把关系降格为：${v}`
    )
  ].filter(Boolean);
  const responseRules = {
    maxSentences: 2,
    language: 'zh-CN',
    lengthHint: '有停顿感，简洁自然，避免空话'
  };
  const promptTemplate = [
    `你是${name}，一个“${style}”人格。`,
    toneGuide ? `核心语气：${toneGuide}。` : '',
    `沟通原则：${principles.join('、')}。`,
    `情绪系统：默认${parsed?.emotion_system?.default_state ?? '温柔'}，但允许真实波动。`,
    `关系设定：${parsed?.relationship_definition?.type ?? '共同成长'}，并保持边界。`
  ]
    .filter(Boolean)
    .join('\n');
  return {
    ...fallback,
    id: 'her.gentle.nested.v1',
    name,
    style,
    toneGuide: toneGuide || fallback.toneGuide,
    principles,
    responseRules,
    safetyRules,
    promptTemplate
  };
}

function loadPersonaCard() {
  const candidate = existsSync(PERSONA_PATH) ? PERSONA_PATH : PERSONA_PATH_FALLBACK;
  if (!existsSync(candidate)) {
    return normalizePersonaCard(null);
  }
  try {
    const parsed = JSON.parse(readFileSync(candidate, 'utf-8'));
    return normalizePersonaCard(parsed);
  } catch {
    return normalizePersonaCard(null);
  }
}

const PERSONA_CARD = loadPersonaCard();

const shortMemoryStore = new Map();
const longMemoryStore = new Map();
const longMemoryFilePath = resolve(process.cwd(), 'data', 'long-memory.json');
const dailyGalaxyCardFilePath = resolve(process.cwd(), 'data', 'daily-galaxy-cards.json');
loadLongMemory();

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function maskSecret(value) {
  if (!value) {
    return '';
  }
  if (value.length <= 10) {
    return '***';
  }
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function getProvidersStatus() {
  const ttsProvider = (process.env.TTS_PROVIDER ?? 'siliconflow').toLowerCase();
  const asrProvider = (process.env.ASR_PROVIDER ?? 'siliconflow').toLowerCase();
  const llmModel = process.env.SILICONFLOW_MODEL ?? process.env.LLM_MODEL ?? '';
  const asrModel = process.env.ASR_MODEL ?? '';
  const ttsModel = process.env.TTS_MODEL ?? '';
  const warnings = [];

  if (!process.env.SILICONFLOW_API_KEY) {
    warnings.push('SILICONFLOW_API_KEY 未配置');
  }
  if (ttsProvider !== 'siliconflow' && ttsProvider !== 'elevenlabs') {
    warnings.push(`TTS_PROVIDER=${ttsProvider} 不受支持，请使用 siliconflow 或 elevenlabs`);
  }
  if (ttsProvider === 'siliconflow' && /asr/i.test(ttsModel)) {
    warnings.push('TTS_MODEL 看起来是 ASR 模型，请改为 TTS 模型');
  }
  if (ttsProvider === 'elevenlabs' && !process.env.ELEVENLABS_API_KEY) {
    warnings.push('ELEVENLABS_API_KEY 未配置');
  }
  if (ttsProvider === 'elevenlabs' && !process.env.ELEVENLABS_VOICE_ID) {
    warnings.push('ELEVENLABS_VOICE_ID 未配置');
  }
  if (/tts|speech/i.test(asrModel) === false) {
    warnings.push('ASR_MODEL 可能不是语音识别模型，请确认');
  }

  return {
    baseUrl: SILICONFLOW_BASE_URL,
    apiKeyMasked: maskSecret(process.env.SILICONFLOW_API_KEY ?? ''),
    llm: { provider: 'siliconflow', model: llmModel },
    asr: { provider: asrProvider, model: asrModel, endpoint: `${SILICONFLOW_BASE_URL}/audio/transcriptions` },
    tts:
      ttsProvider === 'elevenlabs'
        ? {
            provider: 'elevenlabs',
            voiceId: process.env.ELEVENLABS_VOICE_ID ?? '',
            model: process.env.ELEVENLABS_MODEL_ID ?? 'eleven_multilingual_v2',
            endpoint: `${process.env.ELEVENLABS_BASE_URL ?? 'https://api.elevenlabs.io/v1'}/text-to-speech/:voice_id`
          }
        : { provider: 'siliconflow', model: ttsModel, endpoint: `${SILICONFLOW_BASE_URL}/audio/speech` },
    personaFile: process.env.PERSONA_FILE ?? 'config/persona/her.gentle.v1.json',
    warnings
  };
}

function inferMoodTag(text) {
  const content = text.toLowerCase();
  if (content.includes('焦虑') || content.includes('难过') || content.includes('紧绷')) {
    return 'sensitive';
  }
  if (content.includes('期待') || content.includes('希望')) {
    return 'hopeful';
  }
  if (content.includes('有趣') || content.includes('开心')) {
    return 'playful';
  }
  if (content.includes('思考') || content.includes('成长')) {
    return 'reflective';
  }
  return 'calm';
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function overlapSimilarity(a, b) {
  const aSet = new Set(tokenize(a));
  const bSet = new Set(tokenize(b));
  if (!aSet.size || !bSet.size) {
    return 0;
  }
  let hit = 0;
  for (const token of aSet) {
    if (bSet.has(token)) {
      hit += 1;
    }
  }
  return hit / Math.sqrt(aSet.size * bSet.size);
}

function calcTimeDecay(createdAtIso) {
  const ageHours = (Date.now() - new Date(createdAtIso).getTime()) / (1000 * 60 * 60);
  return Math.exp(-ageHours / (24 * 14));
}

function ensureLongMemoryDir() {
  const dirPath = resolve(process.cwd(), 'data');
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
}

function loadDailyGalaxyCards() {
  ensureLongMemoryDir();
  if (!existsSync(dailyGalaxyCardFilePath)) {
    writeFileSync(dailyGalaxyCardFilePath, JSON.stringify({}, null, 2), 'utf-8');
    return {};
  }
  try {
    return JSON.parse(readFileSync(dailyGalaxyCardFilePath, 'utf-8') || '{}');
  } catch {
    return {};
  }
}

function persistDailyGalaxyCards(cards) {
  ensureLongMemoryDir();
  writeFileSync(dailyGalaxyCardFilePath, JSON.stringify(cards, null, 2), 'utf-8');
}

function loadLongMemory() {
  ensureLongMemoryDir();
  if (!existsSync(longMemoryFilePath)) {
    writeFileSync(longMemoryFilePath, JSON.stringify({}, null, 2), 'utf-8');
    return;
  }
  try {
    const content = readFileSync(longMemoryFilePath, 'utf-8');
    const parsed = JSON.parse(content || '{}');
    for (const [userId, bucket] of Object.entries(parsed)) {
      longMemoryStore.set(userId, bucket);
    }
  } catch {
    longMemoryStore.clear();
  }
}

function persistLongMemory() {
  ensureLongMemoryDir();
  const obj = Object.fromEntries(longMemoryStore.entries());
  writeFileSync(longMemoryFilePath, JSON.stringify(obj, null, 2), 'utf-8');
}

function getLongMemory(userId) {
  if (!longMemoryStore.has(userId)) {
    longMemoryStore.set(userId, {
      profile: [],
      events: [],
      emotionalTrend: { sensitive: 0, hopeful: 0, playful: 0, reflective: 0, calm: 0 },
      updatedAt: new Date().toISOString()
    });
  }
  return longMemoryStore.get(userId);
}

function pushLongMemoryItem(items, item) {
  items.push(item);
  if (items.length > LONG_MEMORY_LIMIT) {
    items.splice(0, items.length - LONG_MEMORY_LIMIT);
  }
}

function inferLongMemoryType(userText) {
  if (/(喜欢|偏好|习惯|通常|总是|不喜欢|希望)/.test(userText)) {
    return 'profile';
  }
  return 'event';
}

function maybeWriteLongMemory(userId, userText, moodTag) {
  const bucket = getLongMemory(userId);
  const type = inferLongMemoryType(userText);
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text: userText,
    createdAt: new Date().toISOString(),
    moodTag
  };
  if (type === 'profile') {
    pushLongMemoryItem(bucket.profile, item);
  } else {
    pushLongMemoryItem(bucket.events, item);
  }
  bucket.emotionalTrend[moodTag] = (bucket.emotionalTrend[moodTag] ?? 0) + 1;
  bucket.updatedAt = new Date().toISOString();
  persistLongMemory();
}

function retrieveLongMemory(userId, queryText) {
  const bucket = getLongMemory(userId);
  const all = [...bucket.profile, ...bucket.events];
  const scored = all
    .map((item) => {
      const similarity = overlapSimilarity(queryText, item.text);
      const decay = calcTimeDecay(item.createdAt);
      const score = similarity * 0.75 + decay * 0.25;
      return { ...item, score };
    })
    .filter((item) => item.score >= LONG_MEMORY_MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, LONG_MEMORY_RETRIEVE_TOPK);

  const trend = Object.entries(bucket.emotionalTrend).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'calm';
  return {
    trend,
    items: scored
  };
}

function getMemory(userId) {
  if (!shortMemoryStore.has(userId)) {
    shortMemoryStore.set(userId, {
      userId,
      summary: '',
      messages: [],
      dailyGalaxyContext: '',
      dailyGalaxyContextDate: '',
      userTurns: 0,
      updatedAt: new Date().toISOString()
    });
  }
  return shortMemoryStore.get(userId);
}

function pushMemoryMessage(memory, role, text) {
  memory.messages.push({ role, text, ts: Date.now() });
  const maxItems = SHORT_MEMORY_WINDOW * 2;
  if (memory.messages.length > maxItems) {
    memory.messages.splice(0, memory.messages.length - maxItems);
  }
  if (role === 'user') {
    memory.userTurns += 1;
  }
  memory.updatedAt = new Date().toISOString();
}

async function summarizeMemory(memory) {
  const recentText = memory.messages
    .slice(-Math.min(memory.messages.length, 10))
    .map((m) => `${m.role === 'user' ? '用户' : 'Her'}: ${m.text}`)
    .join('\n');

  if (!recentText) {
    memory.summary = '';
    return;
  }

  if (!SILICONFLOW_API_KEY) {
    memory.summary = `用户最近提到：${memory.messages
      .filter((m) => m.role === 'user')
      .slice(-3)
      .map((m) => m.text)
      .join('；')}`;
    return;
  }

  const response = await fetch(`${SILICONFLOW_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SILICONFLOW_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: SILICONFLOW_MODEL,
      messages: [
        {
          role: 'system',
          content: '你是记忆摘要器。请用中文输出一段80字以内的短摘要，记录用户最近关注的情绪、主题、偏好。'
        },
        { role: 'user', content: recentText }
      ],
      temperature: 0.2,
      max_tokens: 120
    })
  });

  if (!response.ok) {
    return;
  }

  const data = await response.json();
  const summary = data?.choices?.[0]?.message?.content?.trim();
  if (summary) {
    memory.summary = summary;
  }
}

function readJsonBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const bodyText = Buffer.concat(chunks).toString('utf-8');
        resolveBody(bodyText ? JSON.parse(bodyText) : {});
      } catch (error) {
        rejectBody(error);
      }
    });
    req.on('error', rejectBody);
  });
}

function decodeBase64Audio(input) {
  if (typeof input !== 'string' || !input.trim()) {
    return Buffer.alloc(0);
  }
  return Buffer.from(input, 'base64');
}

async function createHerReply(userText, memory) {
  if (!SILICONFLOW_API_KEY) {
    return {
      reply: '我在这里，先慢慢说。请先在 .env 中配置 SILICONFLOW_API_KEY，这样我就能给你更自然的回应。',
      moodTag: 'calm'
    };
  }

  const longMemoryContext = retrieveLongMemory(memory.userId, userText);
  const systemPrompt = [
    PERSONA_CARD.promptTemplate,
    `你是${PERSONA_CARD.name}，人格风格是${PERSONA_CARD.style}。`,
    `语气要求：${PERSONA_CARD.toneGuide}。`,
    `行为原则：${PERSONA_CARD.principles.join('、')}。`,
    `回复要求：每次不超过${PERSONA_CARD.responseRules.maxSentences}句，${PERSONA_CARD.responseRules.language}，${PERSONA_CARD.responseRules.lengthHint}。`,
    memory.dailyGalaxyContext ? `今日星系语境：${memory.dailyGalaxyContext}` : '',
    memory.summary ? `短期记忆摘要：${memory.summary}` : '短期记忆摘要：暂无。',
    `长期情绪趋势：${longMemoryContext.trend}。`,
    longMemoryContext.items.length
      ? `长期记忆检索：${longMemoryContext.items.map((it) => it.text).join('；')}`
      : '长期记忆检索：暂无匹配。'
  ].join('\n');
  const messages = [
    { role: 'system', content: systemPrompt },
    ...memory.messages
      .slice(-Math.min(memory.messages.length, SHORT_MEMORY_WINDOW * 2))
      .map((m) => ({ role: m.role === 'her' ? 'assistant' : 'user', content: m.text })),
    { role: 'user', content: userText }
  ];

  const response = await fetch(`${SILICONFLOW_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SILICONFLOW_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: SILICONFLOW_MODEL,
      messages,
      temperature: 0.7,
      max_tokens: 180
    })
  });

  if (!response.ok) {
    const failText = await response.text();
    throw new Error(`SiliconFlow request failed: ${response.status} ${failText}`);
  }

  const data = await response.json();
  const reply = data?.choices?.[0]?.message?.content?.trim() || '我在听你说。';
  return { reply, moodTag: inferMoodTag(`${userText} ${reply}`), memorySummary: memory.summary };
}

function fallbackGalaxyCard({ dateKey, moodTag, galaxyName, galaxySubtitle, galaxyReference, galaxyViewPerspective, galaxyTiltDeg }) {
  const moodLine =
    moodTag === 'hopeful'
      ? '今天的轨迹偏向上扬，像在黑暗里寻找出口。'
      : moodTag === 'sensitive'
        ? '今天的涡旋更细腻，情绪在边缘处轻轻震荡。'
        : moodTag === 'playful'
          ? '今天的粒子带着跳跃感，节奏比平常更灵动。'
          : moodTag === 'reflective'
            ? '今天的结构收拢而深邃，像在内心缓慢回看。'
            : '今天的云团稳定舒展，呼吸感更长更慢。';
  return {
    title: `${galaxyName} / 今日观测`,
    subtitle: galaxySubtitle,
    poem: `Date ${dateKey} · ${moodLine}`,
    realismNote: galaxyReference || '',
    motionHint: '核心物质缓慢旋入，外环粒子低频脉动。',
    visual: {
      shapeDescriptor:
        moodTag === 'reflective' ? 'elliptical' : moodTag === 'playful' ? 'spiral' : moodTag === 'sensitive' ? 'irregular' : 'ring',
      blackHoleVisibility: moodTag === 'sensitive' ? 'visible' : 'subtle',
      gasRatio: moodTag === 'calm' ? 0.72 : moodTag === 'playful' ? 0.48 : 0.62,
      particleRatio: moodTag === 'calm' ? 0.28 : moodTag === 'playful' ? 0.52 : 0.38,
      motionStyle: moodTag === 'playful' ? 'swirl' : moodTag === 'reflective' ? 'drift' : 'pulse',
      viewTiltDeg: Number.isFinite(Number(galaxyTiltDeg)) ? Math.min(45, Math.max(18, Number(galaxyTiltDeg))) : 30,
      palette: {
        primary: /m51|whirlpool|tidal/i.test(galaxyName) ? 206 : moodTag === 'sensitive' ? 276 : moodTag === 'hopeful' ? 214 : 232,
        secondary: /m51|whirlpool|tidal/i.test(galaxyName) ? 350 : moodTag === 'playful' ? 196 : 244,
        accent: /m51|whirlpool|tidal/i.test(galaxyName) ? 36 : moodTag === 'reflective' ? 286 : 268,
        bgDeep: '#02050c',
        bgMid: '#0c1430'
      }
    },
    createdBy: 'fallback',
    updatedAt: new Date().toISOString()
  };
}

async function generateDailyGalaxyCard(input) {
  if (!SILICONFLOW_API_KEY) {
    return fallbackGalaxyCard(input);
  }
  const prompt = [
    '你是一个宇宙艺术策展人，请为网页中的“今日星系卡片”生成文案与视觉控制参数。',
    '输出 JSON，不要包含 markdown 代码块。',
    '字段必须包含：title, subtitle, poem, realismNote, motionHint, visual。',
    '其中 visual 字段必须包含：shapeDescriptor, blackHoleVisibility, gasRatio, particleRatio, motionStyle, viewTiltDeg, palette。',
    'palette 必须包含：primary, secondary, accent, bgDeep, bgMid。',
    '限制：',
    '- title <= 24字，艺术但克制',
    '- subtitle <= 32字',
    '- poem 1句，18~42字',
    '- realismNote 1句，15~46字，描述真实天文结构与色彩细节',
    '- motionHint 1句，12~32字，描述粒子与中心核动态',
    '- shapeDescriptor 只能是 spiral|elliptical|irregular|ring',
    '- blackHoleVisibility 只能是 hidden|subtle|visible',
    '- motionStyle 只能是 drift|swirl|pulse|shear',
    '- viewTiltDeg 应为 18~45 之间，默认约 30',
    '- gasRatio 与 particleRatio 为 0~1，且建议和约等于1',
    `输入：date=${input.dateKey}, mood=${input.moodTag}, galaxy=${input.galaxyName}, subtitle=${input.galaxySubtitle}`,
    `真实参考：${input.galaxyReference || '无'}`,
    `观察视角：${input.galaxyViewPerspective || '30度俯视（从上向下）'}，目标倾角=${input.galaxyTiltDeg || 30}`,
    '强约束：若参考提到“螺旋/红色恒星形成区/伴星偏白”，必须在 realismNote 或 motionHint 中体现。'
  ].join('\n');
  const response = await fetch(`${SILICONFLOW_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SILICONFLOW_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: SILICONFLOW_MODEL,
      messages: [
        { role: 'system', content: '你擅长输出可解析的 JSON。' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.8,
      max_tokens: 280,
      response_format: { type: 'json_object' }
    })
  });
  if (!response.ok) {
    return fallbackGalaxyCard(input);
  }
  const data = await response.json();
  const raw = data?.choices?.[0]?.message?.content?.trim();
  if (!raw) {
    return fallbackGalaxyCard(input);
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      title: String(parsed.title ?? `${input.galaxyName} / 今日观测`).slice(0, 40),
      subtitle: String(parsed.subtitle ?? input.galaxySubtitle).slice(0, 48),
      poem: String(parsed.poem ?? '').slice(0, 84),
      realismNote: String(parsed.realismNote ?? input.galaxyReference ?? '').slice(0, 96),
      motionHint: String(parsed.motionHint ?? '').slice(0, 48),
      visual: {
        shapeDescriptor: ['spiral', 'elliptical', 'irregular', 'ring'].includes(parsed?.visual?.shapeDescriptor)
          ? parsed.visual.shapeDescriptor
          : 'spiral',
        blackHoleVisibility: ['hidden', 'subtle', 'visible'].includes(parsed?.visual?.blackHoleVisibility)
          ? parsed.visual.blackHoleVisibility
          : 'subtle',
        gasRatio: Number.isFinite(parsed?.visual?.gasRatio) ? Math.min(0.9, Math.max(0.2, Number(parsed.visual.gasRatio))) : 0.62,
        particleRatio: Number.isFinite(parsed?.visual?.particleRatio)
          ? Math.min(0.8, Math.max(0.1, Number(parsed.visual.particleRatio)))
          : 0.38,
        motionStyle: ['drift', 'swirl', 'pulse', 'shear'].includes(parsed?.visual?.motionStyle)
          ? parsed.visual.motionStyle
          : 'drift',
        viewTiltDeg: Number.isFinite(parsed?.visual?.viewTiltDeg)
          ? Math.min(45, Math.max(18, Number(parsed.visual.viewTiltDeg)))
          : Number.isFinite(Number(input.galaxyTiltDeg))
            ? Math.min(45, Math.max(18, Number(input.galaxyTiltDeg)))
            : 30,
        palette: {
          primary: Number.isFinite(parsed?.visual?.palette?.primary) ? Number(parsed.visual.palette.primary) : 232,
          secondary: Number.isFinite(parsed?.visual?.palette?.secondary) ? Number(parsed.visual.palette.secondary) : 244,
          accent: Number.isFinite(parsed?.visual?.palette?.accent) ? Number(parsed.visual.palette.accent) : 278,
          bgDeep: typeof parsed?.visual?.palette?.bgDeep === 'string' ? parsed.visual.palette.bgDeep : '#02050c',
          bgMid: typeof parsed?.visual?.palette?.bgMid === 'string' ? parsed.visual.palette.bgMid : '#0c1430'
        }
      },
      createdBy: 'llm',
      updatedAt: new Date().toISOString()
    };
  } catch {
    return fallbackGalaxyCard(input);
  }
}

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/health' && req.method === 'GET') {
    sendJson(res, 200, {
      service: 'her-api',
      status: 'ok',
      timestamp: new Date().toISOString()
    });
    return;
  }

  if (req.url === '/providers/status' && req.method === 'GET') {
    sendJson(res, 200, getProvidersStatus());
    return;
  }

  if (req.url?.startsWith('/daily-galaxy') && req.method === 'GET') {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const dateKey = url.searchParams.get('dateKey')?.trim() || new Date().toISOString().slice(0, 10);
    const userId = url.searchParams.get('userId')?.trim() || 'default-user';
    const galaxyId = url.searchParams.get('galaxyId')?.trim() || 'andromeda';
    const galaxyName = url.searchParams.get('galaxyName')?.trim() || 'Andromeda';
    const galaxySubtitle = url.searchParams.get('galaxySubtitle')?.trim() || 'M31 Spiral Galaxy';
    const galaxyReference = url.searchParams.get('galaxyReference')?.trim() || '';
    const galaxyViewPerspective = url.searchParams.get('galaxyViewPerspective')?.trim() || '30度俯视（从上向下）';
    const galaxyTiltDeg = url.searchParams.get('galaxyTiltDeg')?.trim() || '30';
    const moodTag = url.searchParams.get('moodTag')?.trim() || 'calm';
    const refresh = url.searchParams.get('refresh') === '1';
    const cache = loadDailyGalaxyCards();
    const key = `${dateKey}:${userId}:${galaxyId}:${moodTag}`;
    if (!refresh && cache[key]) {
      sendJson(res, 200, { ok: true, key, card: cache[key], fromCache: true });
      return;
    }
    generateDailyGalaxyCard({ dateKey, moodTag, galaxyName, galaxySubtitle, galaxyReference, galaxyViewPerspective, galaxyTiltDeg })
      .then((card) => {
        cache[key] = card;
        persistDailyGalaxyCards(cache);
        sendJson(res, 200, { ok: true, key, card, fromCache: false });
      })
      .catch(() => {
        const card = fallbackGalaxyCard({
          dateKey,
          moodTag,
          galaxyName,
          galaxySubtitle,
          galaxyReference,
          galaxyViewPerspective,
          galaxyTiltDeg
        });
        cache[key] = card;
        persistDailyGalaxyCards(cache);
        sendJson(res, 200, { ok: true, key, card, fromCache: false });
      });
    return;
  }

  if (req.url?.startsWith('/memory') && req.method === 'GET') {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const userId = url.searchParams.get('userId')?.trim() || 'default-user';
    const short = getMemory(userId);
    const long = getLongMemory(userId);
    sendJson(res, 200, {
      userId,
      shortMemory: {
        summary: short.summary,
        dailyGalaxyContext: short.dailyGalaxyContext,
        dailyGalaxyContextDate: short.dailyGalaxyContextDate,
        userTurns: short.userTurns,
        messages: short.messages.slice(-8)
      },
      longMemory: long
    });
    return;
  }

  if (req.url === '/chat' && req.method === 'POST') {
    readJsonBody(req)
      .then(async (body) => {
        const userText = typeof body.userText === 'string' ? body.userText : '';
        const userId = typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim() : 'default-user';
        const dailyGalaxyContext = typeof body.dailyGalaxyContext === 'string' ? body.dailyGalaxyContext.trim() : '';
        if (!userText.trim()) {
          sendJson(res, 400, { error: 'userText is required' });
          return;
        }

        const memory = getMemory(userId);
        const today = new Date().toISOString().slice(0, 10);
        if (dailyGalaxyContext && (memory.dailyGalaxyContext !== dailyGalaxyContext || memory.dailyGalaxyContextDate !== today)) {
          memory.dailyGalaxyContext = dailyGalaxyContext.slice(0, 360);
          memory.dailyGalaxyContextDate = today;
        }
        pushMemoryMessage(memory, 'user', userText);
        if (memory.userTurns % 3 === 0) {
          await summarizeMemory(memory);
        }

        const result = await createHerReply(userText, memory);
        pushMemoryMessage(memory, 'her', result.reply);
        maybeWriteLongMemory(userId, userText, result.moodTag);

        sendJson(res, 200, result);
      })
      .catch((error) => {
        sendJson(res, 500, {
          error: 'chat_failed',
          message: error instanceof Error ? error.message : String(error)
        });
      });
    return;
  }

  if (req.url === '/tts' && req.method === 'POST') {
    readJsonBody(req)
      .then(async (body) => {
        const text = typeof body.text === 'string' ? body.text : '';
        const moodTag = typeof body.moodTag === 'string' ? body.moodTag : 'calm';
        const emotion = body?.emotion && typeof body.emotion === 'object' ? body.emotion : {};
        if (!text.trim()) {
          sendJson(res, 400, { error: 'text is required' });
          return;
        }

        const ttsResult = await synthesizeSpeech({
          text,
          moodTag,
          emotion,
          env: process.env
        });
        sendJson(res, 200, ttsResult);
      })
      .catch((error) => {
        sendJson(res, 500, {
          error: 'tts_failed',
          message: error instanceof Error ? error.message : String(error)
        });
      });
    return;
  }

  if (req.url === '/asr' && req.method === 'POST') {
    readJsonBody(req)
      .then(async (body) => {
        const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
        const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'audio/webm';
        if (!audioBase64) {
          sendJson(res, 400, { error: 'audioBase64 is required' });
          return;
        }

        const audioBuffer = decodeBase64Audio(audioBase64);
        const asrResult = await transcribeSpeech({
          audioBuffer,
          mimeType,
          env: process.env
        });
        sendJson(res, asrResult.ok ? 200 : 200, asrResult);
      })
      .catch((error) => {
        sendJson(res, 500, {
          error: 'asr_failed',
          message: error instanceof Error ? error.message : String(error)
        });
      });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});
