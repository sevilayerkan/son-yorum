import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useGame } from '../game/GameContext';
import {
  activateMeasurement,
  ANALYTICS_CONSENT_EVENT,
  browserAnalyticsConfig,
  browserConsent,
  chooseAnalyticsConsent,
  pauseMeasurement,
  reloadIfPending,
  snapshotAppearanceOnce,
  trackBrowserAction,
  trackBrowserPage,
  watchAppearance,
} from './browser';
import { t } from '../i18n';

function useConsentChoice(): ReturnType<typeof browserConsent> {
  const [choice, setChoice] = useState(browserConsent);
  useEffect(() => {
    const sync = (): void => {
      setChoice(browserConsent());
    };
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sync);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, sync);
    };
  }, []);
  return choice;
}

export function AnalyticsConsentControl() {
  const config = browserAnalyticsConfig();
  const choice = useConsentChoice();
  if (!config.enabled) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2">
      <p className="px-1 text-sm text-muted">{t('Kullanım ölçümü')}</p>
      <div className="flex gap-2">
        <button
          className="btn-quiet min-h-11 flex-1"
          type="button"
          aria-pressed={choice === 'rejected'}
          onClick={() => {
            chooseAnalyticsConsent('rejected');
          }}
        >
          {t('Reddet')}
        </button>
        <button
          className="btn-quiet min-h-11 flex-1"
          type="button"
          aria-pressed={choice === 'accepted'}
          onClick={() => {
            chooseAnalyticsConsent('accepted');
          }}
        >
          {t('Kabul et')}
        </button>
      </div>
    </div>
  );
}

function AnalyticsConsentBanner() {
  return (
    <div
      role="dialog"
      aria-label={t('Kullanım ölçümü')}
      className="fixed inset-x-3 bottom-3 z-[70] mx-auto flex max-w-xl flex-col gap-3 rounded-xl border border-border bg-surface p-3 text-sm shadow-lg sm:flex-row sm:items-center"
    >
      <p className="min-w-0 flex-1 text-muted">
        {t('Sayfa ve görünüm tercihlerini ölçmek için onayın gerekir.')}{' '}
        <Link className="underline" to="/privacy">
          {t('Gizlilik')}
        </Link>
      </p>
      <div className="flex gap-2">
        <button
          className="btn-quiet min-h-11 flex-1"
          type="button"
          onClick={() => {
            chooseAnalyticsConsent('rejected');
          }}
        >
          {t('Reddet')}
        </button>
        <button
          className="btn-quiet min-h-11 flex-1"
          type="button"
          onClick={() => {
            chooseAnalyticsConsent('accepted');
          }}
        >
          {t('Kabul et')}
        </button>
      </div>
    </div>
  );
}

/**
 * Page views, the consent banner, appearance changes, and the gtag.js lifecycle. This host is not
 * mounted on /admin or /dev, so unmounting pauses measurement before those routes render.
 */
export function AnalyticsHost() {
  const location = useLocation();
  const { room } = useGame();
  const config = browserAnalyticsConfig();
  const choice = useConsentChoice();
  const previous = useRef<string | null>(null);

  useEffect(() => watchAppearance(), []);

  useEffect(
    () => () => {
      pauseMeasurement();
    },
    [],
  );

  useEffect(() => {
    reloadIfPending(location.pathname);
    if (choice !== 'accepted') return;
    activateMeasurement(location.pathname);
    trackBrowserPage(location.pathname, location.key);
    snapshotAppearanceOnce();
  }, [choice, location.key, location.pathname]);

  useEffect(() => {
    if (room === null) return;
    const prior = previous.current;
    previous.current = `${room.code}:${room.status}`;
    if (prior === null) return;
    const [code, status] = prior.split(':');
    if (code === room.code && status === 'playing' && room.status === 'finished') {
      trackBrowserAction(
        'game_completed',
        { mode: room.mode },
        `completed:${room.code}:${String(room.version)}`,
      );
    }
  }, [room]);

  if (!config.enabled || choice !== null) return null;
  return <AnalyticsConsentBanner />;
}
