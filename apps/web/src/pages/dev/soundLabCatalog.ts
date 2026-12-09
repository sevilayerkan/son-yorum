import { SOUND_CUES, type SoundCue } from '../../game/table/audioPolicy';

export interface SoundLabel {
  title: string;
  detail: string;
}

/** Turkish names for the cues already defined in the game. */
export const SOUND_LABELS: Record<SoundCue, SoundLabel> = {
  deal: { title: 'Dağıtma', detail: 'Açılışta kartlar dağıtılırken' },
  draw: { title: 'Kart çekme', detail: 'Desteden bir kart çekilirken' },
  play: { title: 'Kart oynama', detail: 'Bir yorum veya özel kart masaya inerken' },
  reveal: { title: 'Yorum açılması', detail: 'Değerlendirmede yorumlar açılırken' },
  attack: { title: 'Saldırı', detail: 'Linç veya Viral oldu' },
  defense: { title: 'Savunma', detail: 'Linç Savar' },
  exchange: { title: 'Kart değişimi', detail: 'DM, takip veya el değişimi' },
  direction: { title: 'Yön değişimi', detail: 'U dönüşü' },
  'last-call': { title: 'Son Yorum', detail: 'Son Yorum çağrısı' },
  winner: { title: 'Tur kazananı', detail: 'Tweetin kazananı belli olurken' },
  match: { title: 'Oyun sonu', detail: 'Maç sonucu açıklanırken' },
};

/** Same cue, as fast as the game will actually play it. */
export const RAPID_CUE: SoundCue = 'draw';
export const RAPID_COUNT = 6;

/** Distinct cues. playCue lets these overlap; the match planner still caps a step at two. */
export const OVERLAP_CUES: readonly SoundCue[] = ['attack', 'defense', 'exchange'];

export function soundCatalogComplete(): boolean {
  return SOUND_CUES.every((cue) => SOUND_LABELS[cue].title.length > 0);
}
