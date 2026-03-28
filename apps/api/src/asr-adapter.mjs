// ASR adapter for cloud speech-to-text providers.

function normalizeBaseUrl(baseUrl) {
  return (baseUrl ?? 'https://api.siliconflow.cn/v1').replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
}

export async function transcribeSpeech({ audioBuffer, mimeType, env }) {
  const provider = (env.ASR_PROVIDER ?? 'siliconflow').toLowerCase();
  if (!audioBuffer || !audioBuffer.length) {
    return { ok: false, provider, reason: 'empty_audio', message: '空音频。' };
  }

  if (provider !== 'siliconflow') {
    return {
      ok: false,
      provider,
      reason: 'unsupported_provider',
      message: `暂未实现 ASR provider=${provider}，请先使用 siliconflow。`
    };
  }

  const apiKey = env.SILICONFLOW_API_KEY ?? '';
  const model = env.ASR_MODEL ?? '';
  const baseUrl = normalizeBaseUrl(env.SILICONFLOW_BASE_URL);

  if (!apiKey || !model) {
    return {
      ok: false,
      provider,
      reason: 'missing_config',
      message: '缺少 SILICONFLOW_API_KEY 或 ASR_MODEL。'
    };
  }
  if (/tts|speech-1\.5|cosyvoice|indextts/i.test(model)) {
    return {
      ok: false,
      provider,
      reason: 'invalid_model_type',
      message: `ASR_MODEL=${model} 看起来是 TTS 模型，请改为语音识别模型。`
    };
  }

  try {
    const formData = new FormData();
    const blob = new Blob([audioBuffer], { type: mimeType || 'audio/webm' });
    formData.append('file', blob, 'speech.webm');
    formData.append('model', model);
    formData.append('language', 'zh');
    formData.append('response_format', 'json');

    const response = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: formData
    });

    if (!response.ok) {
      const text = await response.text();
      return {
        ok: false,
        provider,
        reason: 'http_error',
        message: `ASR HTTP ${response.status}: ${text}`
      };
    }

    const data = await response.json();
    const transcript =
      (typeof data?.text === 'string' && data.text.trim()) ||
      (typeof data?.transcript === 'string' && data.transcript.trim()) ||
      '';

    if (!transcript) {
      return {
        ok: false,
        provider,
        reason: 'empty_transcript',
        message: 'ASR 未返回可用文本。'
      };
    }

    return { ok: true, provider, transcript };
  } catch (error) {
    return {
      ok: false,
      provider,
      reason: 'network_error',
      message: error instanceof Error ? error.message : String(error)
    };
  }
}
