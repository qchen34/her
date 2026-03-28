// Core state machine logic for Her conversation lifecycle and transition guards.
import { AppEvent, AppState } from '@her/shared-types';

export const APP_STATES: AppState[] = [
  'idle',
  'listening',
  'thinking',
  'speaking',
  'afterglow'
];

type TransitionMap = Record<AppState, Partial<Record<AppEvent['type'], AppState>>>;

const TRANSITIONS: TransitionMap = {
  idle: {
    START_LISTENING: 'listening'
  },
  listening: {
    STOP_LISTENING: 'thinking',
    RESET: 'idle'
  },
  thinking: {
    LLM_READY: 'speaking',
    RESET: 'idle'
  },
  speaking: {
    TTS_READY: 'speaking',
    PLAYBACK_FINISHED: 'afterglow',
    RESET: 'idle'
  },
  afterglow: {
    START_LISTENING: 'listening',
    RESET: 'idle'
  }
};

export function canTransition(from: AppState, event: AppEvent): boolean {
  return Boolean(TRANSITIONS[from][event.type]);
}

export function transitionState(from: AppState, event: AppEvent): AppState {
  const to = TRANSITIONS[from][event.type];
  if (!to) {
    throw new Error(`Invalid transition: ${from} --${event.type}--> ?`);
  }
  return to;
}

export function safeTransitionState(from: AppState, event: AppEvent): AppState {
  return TRANSITIONS[from][event.type] ?? from;
}
