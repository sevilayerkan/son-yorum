/** Live turn-engine phases. The game state itself is `GameState` in `types.ts`. */
export const V1_PHASES = ['TURN', 'EVALUATION', 'PIN_BONUS', 'FINISHED'] as const;
export type V1Phase = (typeof V1_PHASES)[number];
export const V1_KEYBOARD_GRAPHEME_MAX = 280;
