import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  placeSettingsPopover,
  TOOLBAR_LABELS,
  volumePercentLabel,
  volumeSliderDisabled,
} from './toolbarLayout';

describe('settings popover placement', () => {
  const popover = { width: 256, height: 180 };
  const anchor = { top: 16, left: 280, width: 88, height: 44 };

  it('anchors below the button and stays inside the viewport', () => {
    const placed = placeSettingsPopover(anchor, popover, { width: 360, height: 800 }, null);
    expect(placed.top).toBe(16 + 44 + 8);
    expect(placed.left).toBeGreaterThanOrEqual(8);
    expect(placed.left + popover.width).toBeLessThanOrEqual(360 - 8);
    expect(placed.above).toBe(false);
  });

  it('moves above the button when the lower side does not fit', () => {
    const low = { top: 220, left: 80, width: 44, height: 44 };
    const placed = placeSettingsPopover(low, popover, { width: 400, height: 320 }, null);
    expect(placed.above).toBe(true);
    expect(placed.top).toBeGreaterThanOrEqual(8);
  });

  it('avoids the hand dock without changing the anchor box', () => {
    const before = { ...anchor };
    const dock = { top: 250, left: 0, width: 800, height: 350 };
    const placed = placeSettingsPopover(
      anchor,
      { width: 256, height: 200 },
      { width: 800, height: 600 },
      dock,
    );
    expect(anchor).toEqual(before);
    expect(placed.top + 200).toBeLessThanOrEqual(dock.top);
  });
});

describe('volume slider', () => {
  it('follows the sound switch', () => {
    expect(volumeSliderDisabled(false)).toBe(true);
    expect(volumeSliderDisabled(true)).toBe(false);
    expect(volumePercentLabel(0.5)).toBe('50%');
    expect(volumePercentLabel(0)).toBe('0%');
    expect(volumePercentLabel(1)).toBe('100%');
  });
});

describe('toolbar presentation', () => {
  it('keeps one settings control and a fixed popover', () => {
    const page = readFileSync(new URL('../../pages/PlayPage.tsx', import.meta.url), 'utf8');
    const toolbar = readFileSync(new URL('./GameToolbar.tsx', import.meta.url), 'utf8');
    const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
    expect(page).toContain('<GameToolbar');
    expect(page).toContain("send('room:leave'");
    expect(page).toContain('rememberPrefs');
    expect(page).toContain('unlockSound');
    expect(page).toContain('data-hand-dock');
    expect(page).not.toContain('aria-label="Ses düzeyi"');
    expect(TOOLBAR_LABELS.settings).toBe('Ayarlar');
    expect(TOOLBAR_LABELS.rules).toBe('Kurallar');
    expect(TOOLBAR_LABELS.leave).toBe('Ayrıl');
    expect(TOOLBAR_LABELS.motion).toBe('Animasyonlar');
    expect(TOOLBAR_LABELS.sound).toBe('Ses efektleri');
    expect(TOOLBAR_LABELS.volume).toBe('Ses seviyesi');
    expect(toolbar).toContain('TOOLBAR_LABELS.settings');
    expect(toolbar).toContain('TOOLBAR_LABELS.motion');
    expect(toolbar).toContain('TOOLBAR_LABELS.volume');
    expect(toolbar).toContain('flex-nowrap');
    expect(toolbar).toContain('createPortal');
    expect(toolbar).toContain('volumeSliderDisabled');
    expect(toolbar).not.toContain('writePrefs');
    expect(css).toMatch(/\.settings-popover\s*\{[^}]*position:\s*fixed/);
    expect(css).toMatch(/\.toolbar-control\s*\{[^}]*min-height:\s*2\.75rem/);
    expect(css).toMatch(/\.toolbar-control-icon\s*\{[^}]*width:\s*2\.75rem/);
  });
});

describe('host pause controls', () => {
  it('lets only the host stop and resume, and freezes the countdown', () => {
    const page = readFileSync(new URL('../../pages/PlayPage.tsx', import.meta.url), 'utf8');
    const toolbar = readFileSync(new URL('./GameToolbar.tsx', import.meta.url), 'utf8');
    expect(TOOLBAR_LABELS.pause).toBe('Oyunu durdur');
    expect(TOOLBAR_LABELS.resume).toBe('Oyunu sürdür');
    expect(page).toContain("send('room:pause', { paused })");
    expect(page).toContain("const canPause = isOwner && room.status === 'playing';");
    expect(page).toContain('Oyun durduruldu.');
    expect(page).toContain('frozenAt ?? now');
    expect(toolbar).toContain('{canPause ? (');
    expect(toolbar).toContain('oyun durduruldu');
  });
});

describe('icon-only actions', () => {
  it('draws every toolbar action and the rules close button as a named icon', () => {
    const page = readFileSync(new URL('../../pages/PlayPage.tsx', import.meta.url), 'utf8');
    const toolbar = readFileSync(new URL('./GameToolbar.tsx', import.meta.url), 'utf8');
    expect(toolbar).toContain('<BookIcon />');
    expect(toolbar).toContain('<LeaveIcon />');
    expect(toolbar).toContain('<GearIcon />');
    expect(toolbar).toContain('aria-label={label}');
    expect(toolbar).not.toContain('TOOLBAR_LABELS.rules}</');
    expect(page).toContain('<CloseIcon />');
    expect(page).toContain("aria-label={t('Kapat')}");
  });
});
