// Shared domain and transport types used across web, api, and core packages.
export type AppState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'afterglow';

export type EmotionVector = {
  valence: number;
  arousal: number;
};

export type PersonaStyle = 'gentle_companion';

export type PersonaCard = {
  id: string;
  style: PersonaStyle;
  toneGuide: string;
  boundaries: string[];
  supportPrinciples: string[];
};

export type TodayMoodTag = 'calm' | 'hopeful' | 'sensitive' | 'playful' | 'reflective';

export type ParticleShape = 'ring' | 'ribbon' | 'cloud' | 'dual_core' | 'surge';

export type TodayArtworkPreset = {
  dateKey: string;
  seed: string;
  moodTag: TodayMoodTag;
  shape: ParticleShape;
  emotion: EmotionVector;
  createdAt: string;
};

export type AppEvent =
  | { type: 'START_LISTENING' }
  | { type: 'STOP_LISTENING' }
  | { type: 'ASR_READY' }
  | { type: 'LLM_READY' }
  | { type: 'TTS_READY' }
  | { type: 'PLAYBACK_FINISHED' }
  | { type: 'RESET' };

export type HealthResponse = {
  service: 'her-api';
  status: 'ok';
  timestamp: string;
};
