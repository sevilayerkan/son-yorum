import { clampVolume, type TablePrefs } from '../game/table/prefs';
import { SEASONAL_DEFAULTS, type SeasonalPrefs } from '../theme/seasonal';
import { DEFAULT_THEME, type ThemeId } from '../theme/themes';

export type VolumeRange = 'muted' | 'low' | 'medium' | 'high';

export interface AppearanceState {
  theme: ThemeId;
  seasonal: SeasonalPrefs;
  prefs: TablePrefs;
  reducedMotion: boolean;
}

/** 0 is muted, below 0.5 is low, below 0.8 is medium, and the rest is high. */
export function volumeRange(volume: number): VolumeRange {
  const value = clampVolume(volume);
  if (value <= 0) return 'muted';
  if (value < 0.5) return 'low';
  if (value < 0.8) return 'medium';
  return 'high';
}

function onOff(value: boolean): 'on' | 'off' {
  return value ? 'on' : 'off';
}

export function matchesDefaults(state: AppearanceState): boolean {
  const motionDefault = !state.reducedMotion;
  return (
    state.theme === DEFAULT_THEME &&
    state.seasonal.snow === SEASONAL_DEFAULTS.snow &&
    state.seasonal.lights === SEASONAL_DEFAULTS.lights &&
    state.seasonal.decor === SEASONAL_DEFAULTS.decor &&
    !state.prefs.soundOn &&
    state.prefs.motionOn === motionDefault &&
    volumeRange(state.prefs.volume) === volumeRange(0.5)
  );
}

/** Seasonal decorations are on while the base theme is not the Christmas theme. */
export function seasonalIndependent(state: AppearanceState): boolean {
  const decorated = state.seasonal.snow || state.seasonal.lights || state.seasonal.decor;
  return decorated && state.theme !== 'christmas';
}

export function appearanceSnapshot(state: AppearanceState): Record<string, string> {
  return {
    snapshot: 'yes',
    theme: state.theme,
    snow: onOff(state.seasonal.snow),
    lights: onOff(state.seasonal.lights),
    decor: onOff(state.seasonal.decor),
    sound: onOff(state.prefs.soundOn),
    motion: onOff(state.prefs.motionOn),
    reduced_motion: onOff(state.reducedMotion),
    volume_range: volumeRange(state.prefs.volume),
    matches_defaults: matchesDefaults(state) ? 'yes' : 'no',
    seasonal_independent: seasonalIndependent(state) ? 'yes' : 'no',
  };
}

export interface AppearanceChange {
  event: 'theme_changed' | 'appearance_setting_changed';
  params: Record<string, string>;
}

/** One event per changed control. A volume move inside the same range is not a change. */
export function appearanceChanges(
  before: AppearanceState,
  after: AppearanceState,
): AppearanceChange[] {
  const changes: AppearanceChange[] = [];
  if (before.theme !== after.theme) {
    changes.push({
      event: 'theme_changed',
      params: { snapshot: 'no', theme: after.theme },
    });
  }
  const flags: readonly (readonly ['snow' | 'lights' | 'decor', boolean, boolean])[] = [
    ['snow', before.seasonal.snow, after.seasonal.snow],
    ['lights', before.seasonal.lights, after.seasonal.lights],
    ['decor', before.seasonal.decor, after.seasonal.decor],
  ];
  for (const [setting, previous, next] of flags) {
    if (previous === next) continue;
    changes.push({
      event: 'appearance_setting_changed',
      params: { snapshot: 'no', setting, value: onOff(next) },
    });
  }
  if (before.prefs.soundOn !== after.prefs.soundOn) {
    changes.push({
      event: 'appearance_setting_changed',
      params: { snapshot: 'no', setting: 'sound', value: onOff(after.prefs.soundOn) },
    });
  }
  if (before.prefs.motionOn !== after.prefs.motionOn) {
    changes.push({
      event: 'appearance_setting_changed',
      params: { snapshot: 'no', setting: 'motion', value: onOff(after.prefs.motionOn) },
    });
  }
  const previousVolume = volumeRange(before.prefs.volume);
  const nextVolume = volumeRange(after.prefs.volume);
  if (previousVolume !== nextVolume) {
    changes.push({
      event: 'appearance_setting_changed',
      params: { snapshot: 'no', setting: 'volume', value: nextVolume },
    });
  }
  if (before.reducedMotion !== after.reducedMotion) {
    changes.push({
      event: 'appearance_setting_changed',
      params: {
        snapshot: 'no',
        setting: 'reduced_motion',
        value: onOff(after.reducedMotion),
      },
    });
  }
  return changes;
}
