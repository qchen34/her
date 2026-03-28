// Unit tests for valid/invalid transitions in the core conversation state machine.
import { AppState } from '@her/shared-types';
import { describe, expect, it } from 'vitest';
import { canTransition, safeTransitionState, transitionState } from './index';

describe('app state machine', () => {
  it('allows legal flow from idle to afterglow', () => {
    let state: AppState = 'idle';
    state = transitionState(state, { type: 'START_LISTENING' });
    state = transitionState(state, { type: 'STOP_LISTENING' });
    state = transitionState(state, { type: 'LLM_READY' });
    state = transitionState(state, { type: 'PLAYBACK_FINISHED' });

    expect(state).toBe('afterglow');
  });

  it('rejects illegal transition', () => {
    expect(() => transitionState('idle', { type: 'PLAYBACK_FINISHED' })).toThrow(
      'Invalid transition: idle --PLAYBACK_FINISHED--> ?'
    );
  });

  it('canTransition returns false for illegal edges', () => {
    expect(canTransition('idle', { type: 'PLAYBACK_FINISHED' })).toBe(false);
    expect(canTransition('speaking', { type: 'PLAYBACK_FINISHED' })).toBe(true);
  });

  it('safeTransitionState keeps current state for illegal edges', () => {
    expect(safeTransitionState('idle', { type: 'PLAYBACK_FINISHED' })).toBe('idle');
  });
});
