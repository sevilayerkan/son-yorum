import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUND_CUES } from '../../game/table/audioPolicy';
import { soundContextState, soundUnlocked } from '../../game/table/sound';
import { OVERLAP_CUES, RAPID_CUE, soundCatalogComplete, SOUND_LABELS } from './soundLabCatalog';

describe('sound lab', () => {
  it('names every production cue and no extra ones', () => {
    expect(soundCatalogComplete()).toBe(true);
    expect(Object.keys(SOUND_LABELS).sort()).toEqual([...SOUND_CUES].sort());
    expect(SOUND_CUES).toContain(RAPID_CUE);
    expect(new Set(OVERLAP_CUES).size).toBe(OVERLAP_CUES.length);
    for (const cue of OVERLAP_CUES) expect(SOUND_CUES).toContain(cue);
  });

  it('reads the audio context without creating one', () => {
    expect(soundUnlocked()).toBe(false);
    expect(soundContextState()).toBe('none');
  });

  it('keeps the page on the production player and out of the production route', () => {
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    const page = readFileSync(new URL('./SoundLabPage.tsx', import.meta.url), 'utf8');
    const nav = readFileSync(new URL('../../site/SiteLayout.tsx', import.meta.url), 'utf8');
    expect(app).toContain('import.meta.env.DEV');
    expect(app).toContain('path="/dev/sounds"');
    expect(app).toContain("import('./pages/dev/SoundLabPage')");
    expect(app).toContain('module.SoundLabPage');
    expect(app).not.toMatch(/from ['"]\.\/pages\/dev\/SoundLabPage['"]/);
    const bench = readFileSync(new URL('./soundBench.tsx', import.meta.url), 'utf8');
    expect(nav).not.toContain('/dev/sounds');
    expect(page).toContain('useSoundBench');
    expect(page).not.toContain('socket.io');
    expect(bench).toContain("from '../../game/table/sound'");
    expect(bench).toContain('playCue(');
    expect(bench).toContain('unlockSound(');
    expect(bench).toContain('releaseSound(');
    expect(bench).not.toContain('createOscillator');
    expect(bench).not.toContain('new AudioContext');
  });
});
