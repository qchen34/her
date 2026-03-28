// TTS adapter skeleton. It normalizes provider selection and returns audio payload when available.

function normalizeBaseUrl(baseUrl) {
  return (baseUrl ?? 'https://api.siliconflow.cn/v1').replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
}

function normalizeElevenLabsBaseUrl(baseUrl) {
  return (baseUrl ?? 'https://api.elevenlabs.io/v1').replace(/\/+$/, '');
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, num));
}

function normalizeEmotionVoiceSettings(emotion, moodTag, env) {
  const defaultStability = Number(env.ELEVENLABS_STABILITY ?? 0.45);
  const defaultSimilarity = Number(env.ELEVENLABS_SIMILARITY_BOOST ?? 0.78);
  const defaultStyle = Number(env.ELEVENLABS_STYLE ?? 0.35);
  const defaultSpeakerBoost = String(env.ELEVENLABS_SPEAKER_BOOST ?? 'true').toLowerCase() !== 'false';
  const moodBias =
    moodTag === 'sensitive'
      ? { stability: 0.62, style: 0.16 }
      : moodTag === 'playful'
        ? { stability: 0.48, style: 0.44 }
        : moodTag === 'reflective'
          ? { stability: 0.6, style: 0.22 }
          : moodTag === 'hopeful'
            ? { stability: 0.5, style: 0.36 }
            : { stability: 0.58, style: 0.2 };
  return {
    stability: clampNumber(emotion?.stability ?? moodBias.stability ?? defaultStability, 0, 1, defaultStability),
    similarity_boost: clampNumber(emotion?.similarityBoost ?? defaultSimilarity, 0, 1, defaultSimilarity),
    style: clampNumber(emotion?.style ?? moodBias.style ?? defaultStyle, 0, 1, defaultStyle),
    use_speaker_boost:
      typeof emotion?.speakerBoost === 'boolean' ? emotion.speakerBoost : defaultSpeakerBoost
  };
}

async function synthesizeWithSiliconFlow({ text, env }) {
  const apiKey = env.SILICONFLOW_API_KEY ?? '';
  const model = env.TTS_MODEL ?? '';
  const baseUrl = normalizeBaseUrl(env.SILICONFLOW_BASE_URL);

  if (!apiKey || !model) {
    return {
      ok: false,
      provider: 'siliconflow',
      reason: 'missing_config',
      message: '缺少 SILICONFLOW_API_KEY 或 TTS_MODEL。'
    };
  }
  if (/asr/i.test(model)) {
    return {
      ok: false,
      provider: 'siliconflow',
      reason: 'invalid_model_type',
      message: `TTS_MODEL=${model} 看起来是 ASR 模型，请改为真正的 TTS 模型。`
    };
  }

  // Skeleton only: API path/params vary by vendor/model. Keep contract stable for future replacement.
  try {
    const response = await fetch(`${baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        input: text,
        voice: env.TTS_VOICE ?? 'female-soft-1',
        response_format: 'mp3'
      })
    });

    if (!response.ok) {
      return {
        ok: false,
        provider: 'siliconflow',
        reason: 'http_error',
        message: `TTS HTTP ${response.status}。`
      };
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const audioBase64 = buffer.toString('base64');
    return {
      ok: true,
      provider: 'siliconflow',
      mimeType: 'audio/mpeg',
      audioBase64
    };
  } catch (error) {
    return {
      ok: false,
      provider: 'siliconflow',
      reason: 'network_error',
      message: `TTS 调用失败：${error instanceof Error ? error.message : String(error)}`
    };
  }
}

async function synthesizeWithElevenLabs({ text, moodTag, emotion, env }) {
  const apiKey = env.ELEVENLABS_API_KEY ?? '';
  const voiceId = env.ELEVENLABS_VOICE_ID ?? '';
  const modelId = env.ELEVENLABS_MODEL_ID ?? 'eleven_multilingual_v2';
  const baseUrl = normalizeElevenLabsBaseUrl(env.ELEVENLABS_BASE_URL);
  const latencyOptimization = Number(env.ELEVENLABS_OPTIMIZE_STREAMING_LATENCY ?? 2);

  if (!apiKey || !voiceId) {
    return {
      ok: false,
      provider: 'elevenlabs',
      reason: 'missing_config',
      message: '缺少 ELEVENLABS_API_KEY 或 ELEVENLABS_VOICE_ID。'
    };
  }

  try {
    const voiceSettings = normalizeEmotionVoiceSettings(emotion, moodTag, env);
    const response = await fetch(`${baseUrl}/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg'
      },
      body: JSON.stringify({
        text,
        model_id: modelId,
        optimize_streaming_latency: Number.isFinite(latencyOptimization) ? latencyOptimization : 2,
        voice_settings: voiceSettings
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false,
        provider: 'elevenlabs',
        reason: 'http_error',
        message: `ElevenLabs TTS HTTP ${response.status}: ${errText.slice(0, 160)}`
      };
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    return {
      ok: true,
      provider: 'elevenlabs',
      mimeType: 'audio/mpeg',
      audioBase64: buffer.toString('base64')
    };
  } catch (error) {
    return {
      ok: false,
      provider: 'elevenlabs',
      reason: 'network_error',
      message: `ElevenLabs TTS 调用失败：${error instanceof Error ? error.message : String(error)}`
    };
  }
}

export async function synthesizeSpeech({ text, moodTag = 'calm', emotion = {}, env }) {
  const provider = (env.TTS_PROVIDER ?? 'siliconflow').toLowerCase();
  if (!text?.trim()) {
    return { ok: false, provider, reason: 'empty_text', message: '空文本无需合成。' };
  }

  if (provider === 'siliconflow') {
    return synthesizeWithSiliconFlow({ text, env });
  }
  if (provider === 'elevenlabs') {
    return synthesizeWithElevenLabs({ text, moodTag, emotion, env });
  }

  return {
    ok: false,
    provider,
    reason: 'unsupported_provider',
    message: `不支持的 TTS_PROVIDER=${provider}，仅支持 siliconflow 或 elevenlabs。`
  };
}
