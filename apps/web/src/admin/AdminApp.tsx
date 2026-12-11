import type { SpecialEffectId } from '@son-yorum/engine';
import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { effectName } from '../game/labels';
import {
  adminFetch,
  AdminError,
  type AdminMode,
  type CardBody,
  type FeedbackBody,
  type GameBody,
  type OverviewBody,
  type RoomBody,
  type SessionBody,
  type SystemBody,
} from './api';
import { BarList } from './charts';
import {
  formatCount,
  formatDecimal,
  formatDuration,
  formatLatency,
  formatPercent,
  formatUtcStamp,
} from './format';
import { dashboardColumns } from './layout';
import { VisiblePoll } from './poll';
import { queryString, utcWindow, type DatePreset } from './ranges';

const SECTIONS = [
  ['overview', 'Genel'],
  ['rooms', 'Odalar'],
  ['games', 'Oyunlar'],
  ['cards', 'Kartlar'],
  ['appearance', 'Görünüm'],
  ['system', 'Sistem'],
  ['feedback', 'Geri bildirim'],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

function isCurrent(ref: { readonly current: boolean }): boolean {
  return ref.current;
}

const MODES: { id: AdminMode; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'multiplayer', label: 'Çok oyunculu' },
  { id: 'single', label: 'Tek oyunculu' },
];

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: 'today', label: 'Bugün' },
  { id: '7d', label: 'Son 7 gün' },
  { id: '30d', label: 'Son 30 gün' },
  { id: 'custom', label: 'Özel aralık' },
  { id: 'all', label: 'Tutulan verinin tümü' },
];

export function AdminApp() {
  const [phase, setPhase] = useState<'loading' | 'disabled' | 'login' | 'ready'>('loading');
  const [loginCsrf, setLoginCsrf] = useState('');
  const [sessionCsrf, setSessionCsrf] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [section, setSection] = useState<SectionId>('overview');
  const [preset, setPreset] = useState<DatePreset>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [mode, setMode] = useState<AdminMode>('all');
  const [width, setWidth] = useState(1280);

  useEffect(() => {
    const measure = (): void => {
      setWidth(window.innerWidth);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, []);

  const sessionAlive = useRef(true);
  useEffect(() => {
    sessionAlive.current = true;
    void (async () => {
      try {
        const session = await adminFetch<SessionBody>('/admin/api/session');
        if (!isCurrent(sessionAlive)) return;
        setSessionCsrf(session.csrfToken);
        setPhase('ready');
      } catch (error) {
        if (!isCurrent(sessionAlive)) return;
        if (error instanceof AdminError && error.status === 404) {
          setPhase('disabled');
          return;
        }
        try {
          const issued = await adminFetch<{ csrfToken: string }>('/admin/api/csrf');
          if (!isCurrent(sessionAlive)) return;
          setLoginCsrf(issued.csrfToken);
          setPhase('login');
        } catch (gateError) {
          if (!isCurrent(sessionAlive)) return;
          setPhase(
            gateError instanceof AdminError && gateError.status === 404 ? 'disabled' : 'login',
          );
        }
      }
    })();
    return () => {
      sessionAlive.current = false;
    };
  }, []);

  const windowRange = utcWindow(preset, new Date(), { from: customFrom, to: customTo });
  const search = windowRange === null ? null : queryString(windowRange, mode);

  async function submit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setLoginError(null);
    try {
      const session = await adminFetch<SessionBody>('/admin/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-csrf-token': loginCsrf },
        body: JSON.stringify({ token: password }),
      });
      setPassword('');
      setSessionCsrf(session.csrfToken);
      setPhase('ready');
    } catch (error) {
      if (error instanceof AdminError && error.status === 429) setLoginError('Çok fazla deneme.');
      else if (error instanceof AdminError && error.status === 404) setPhase('disabled');
      else setLoginError('Giriş yapılamadı.');
    }
  }

  async function logout(): Promise<void> {
    try {
      await adminFetch('/admin/api/logout', {
        method: 'POST',
        headers: { 'x-csrf-token': sessionCsrf },
      });
    } catch {
      // A failed logout still returns the operator to the login form.
    }
    setPhase('login');
    try {
      const gate = await adminFetch<{ csrfToken: string }>('/admin/api/csrf');
      setLoginCsrf(gate.csrfToken);
    } catch {
      setLoginCsrf('');
    }
  }

  if (phase === 'loading') return <Shell>Rapor hazırlanıyor…</Shell>;
  if (phase === 'disabled') return <Shell>Yönetici girişi bu sunucuda kapalı.</Shell>;
  if (phase === 'login') {
    return (
      <Shell>
        <form
          onSubmit={(event) => void submit(event)}
          className="mx-auto flex w-full max-w-sm flex-col gap-3"
        >
          <h1 className="text-xl font-semibold text-ink">Yönetici girişi</h1>
          <label className="text-sm text-muted" htmlFor="admin-token">
            Yönetici anahtarı
          </label>
          <input
            id="admin-token"
            className="field"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
          <button className="btn-quiet" type="submit">
            Giriş yap
          </button>
          {loginError ? <p role="alert">{loginError}</p> : null}
        </form>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink">Yönetim</h1>
        <button className="btn-quiet" type="button" onClick={() => void logout()}>
          Çıkış
        </button>
      </div>
      <p className="text-sm text-muted">Rapor saati UTC. Sayılar veritabanındaki toplamlardır.</p>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Bölümler">
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            className="btn-quiet"
            type="button"
            role="tab"
            aria-selected={section === id}
            onClick={() => {
              setSection(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {section !== 'system' && section !== 'appearance' ? (
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((item) => (
            <button
              key={item.id}
              className="btn-quiet"
              type="button"
              aria-pressed={preset === item.id}
              onClick={() => {
                setPreset(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
          {MODES.map((item) => (
            <button
              key={item.id}
              className="btn-quiet"
              type="button"
              aria-pressed={mode === item.id}
              onClick={() => {
                setMode(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
          {preset === 'custom' ? (
            <div className="flex flex-wrap gap-2">
              <input
                className="field"
                type="date"
                aria-label="Başlangıç UTC"
                value={customFrom}
                onChange={(event) => {
                  setCustomFrom(event.target.value);
                }}
              />
              <input
                className="field"
                type="date"
                aria-label="Bitiş UTC"
                value={customTo}
                onChange={(event) => {
                  setCustomTo(event.target.value);
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {search === null ? <p role="alert">Tarih aralığı geçersiz.</p> : null}
      <div
        className={
          dashboardColumns(width) === 1 ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-2 gap-4'
        }
      >
        {section === 'overview' && search !== null ? <OverviewPanel search={search} /> : null}
        {section === 'rooms' && search !== null ? <RoomsPanel search={search} /> : null}
        {section === 'games' && search !== null ? <GamesPanel search={search} /> : null}
        {section === 'cards' && search !== null ? <CardsPanel search={search} /> : null}
        {section === 'appearance' ? <AppearancePanel /> : null}
        {section === 'system' ? <SystemPanel /> : null}
        {section === 'feedback' && search !== null ? <FeedbackPanel search={search} /> : null}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-4 px-4 py-6 text-ink">
      {children}
    </main>
  );
}

function useReport<T>(
  path: string | null,
  hint: T | null = null,
): {
  data: T | null;
  error: string | null;
  loading: boolean;
} {
  const [data, setData] = useState<T | null>(hint);
  const [error, setError] = useState<string | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  useEffect(() => {
    if (path === null) return;
    const gate = { cancelled: false };
    void adminFetch<T>(path)
      .then((body) => {
        if (gate.cancelled) return;
        setData(body);
        setError(null);
        setLoadedPath(path);
      })
      .catch((caught: unknown) => {
        if (gate.cancelled) return;
        setData(null);
        setError(
          caught instanceof AdminError && caught.status === 401
            ? 'unauthorized'
            : 'Rapor alınamadı.',
        );
        setLoadedPath(path);
      });
    return () => {
      gate.cancelled = true;
    };
  }, [path]);
  const settled = loadedPath === path;
  return {
    data: settled ? data : null,
    error: settled ? error : null,
    loading: path !== null && !settled,
  };
}

function Status({
  loading,
  error,
  empty,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
}) {
  if (loading) return <p>Rapor hazırlanıyor…</p>;
  if (error === 'unauthorized') return <p role="alert">Oturum geçersiz.</p>;
  if (error !== null) return <p role="alert">{error}</p>;
  if (empty) return <p>Bu aralıkta kayıt yok.</p>;
  return null;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <article className="rounded-xl border border-border bg-surface p-3" title={hint}>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </article>
  );
}

function OverviewPanel({ search }: { search: string }) {
  const report = useReport<OverviewBody>(`/admin/api/overview?${search}`);
  const body = report.data;
  const status = (
    <Status
      loading={report.loading}
      error={report.error}
      empty={
        body !== null && body.games.started === 0 && body.activity.every((day) => day.started === 0)
      }
    />
  );
  if (body === null) return status;
  return (
    <>
      {status}
      <Stat
        label="Bağlı insan"
        value={formatCount(body.live.connectedHumanPlayers)}
        hint="Şu an. Tarih filtresinden bağımsız."
      />
      <Stat
        label="Aktif oda"
        value={formatCount(body.live.activeRooms)}
        hint="Şu an. Tarih filtresinden bağımsız."
      />
      <Stat
        label="Duraklatılmış oda"
        value={formatCount(body.live.pausedRooms)}
        hint="Şu an. Tarih filtresinden bağımsız."
      />
      <Stat
        label="Bekleyen lobi"
        value={formatCount(body.live.waitingLobbies)}
        hint="Şu an. Tarih filtresinden bağımsız."
      />
      <Stat label="Başlayan oyun" value={formatCount(body.games.started)} />
      <Stat label="Tamamlanan oyun" value={formatCount(body.games.completed)} />
      <Stat label="Terk edilen oyun" value={formatCount(body.games.abandoned)} />
      <Stat label="Süren oyun" value={formatCount(body.games.ongoing)} />
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="mb-2 font-semibold">Oyun hareketi</h2>
        <BarList
          caption="Günlük başlayan oyun"
          items={body.activity.map((day) => ({ label: day.day.slice(5), value: day.started }))}
        />
      </article>
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="mb-2 font-semibold">Çok oyunculu ve tek oyunculu</h2>
        <BarList
          caption="Oyun dağılımı"
          items={[
            { label: 'Çok oyunculu', value: body.games.multiplayer },
            { label: 'Tek oyunculu', value: body.games.soloGames },
          ]}
        />
      </article>
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="mb-2 font-semibold">Dış ölçüm</h2>
        <p className="mb-2 text-sm text-muted">Ziyaretçi toplamları birleştirilmez.</p>
        <p className="flex flex-col gap-2">
          <a
            className="underline"
            href={body.external.googleAnalytics}
            rel="noreferrer"
            target="_blank"
          >
            Google Analytics
          </a>
          <a className="underline" href={body.external.cloudflare} rel="noreferrer" target="_blank">
            Cloudflare
          </a>
        </p>
      </article>
    </>
  );
}

function RoomsPanel({ search }: { search: string }) {
  const report = useReport<RoomBody>(`/admin/api/rooms?${search}`);
  const body = report.data;
  if (body === null) return <Status loading={report.loading} error={report.error} empty={false} />;
  const primary = Object.entries(body.primaryRoomSize.distribution).map(([label, value]) => ({
    label,
    value,
  }));
  return (
    <>
      <Status loading={false} error={report.error} empty={body.roomsCreated === 0} />
      <Stat label="Oluşturulan oda" value={formatCount(body.roomsCreated)} />
      <Stat
        label="Oyun başına insan"
        value={formatDecimal(body.averageHumansAtGameStart)}
        hint="Çok oyunculu oyunların başlangıcındaki insan sayısı."
      />
      <Stat
        label="Oda başına oyun"
        value={formatDecimal(body.gamesPerRoom)}
        hint="Başlamamış odalar sıfır sayılır."
      />
      <Stat
        label="Oda dönüşümü"
        value={formatPercent(body.funnel.roomConversionRate)}
        hint="Başlayan / oluşturulan çok oyunculu oda. Oluşturma kohortu."
      />
      <Stat
        label="Lobi terk oranı"
        value={formatPercent(body.funnel.lobbyAbandonmentRate)}
        hint="Başlamadan kapanan / (başlamadan kapanan + başlayan). Bekleyen lobiler paydada yoktur."
      />
      <Stat
        label="Oda rövanş oranı"
        value={formatPercent(body.funnel.completedToRematch)}
        hint="Rövanşlı oda / en az bir oyunu biten oda."
      />
      <Stat
        label="Bekleyen lobi"
        value={formatCount(body.funnel.pendingLobbies)}
        hint="Henüz kapanmamış ve oyun başlamamış odalar. Başarısız dönüşüm sayılmaz."
      />
      <Stat label="Hiç başlamayan oda" value={formatCount(body.neverStartedRooms)} />
      <Stat label="Lobi bekleme ortalama" value={formatDuration(body.lobbyWaitMs.average)} />
      <Stat label="Lobi bekleme medyan" value={formatDuration(body.lobbyWaitMs.median)} />
      <article
        className="rounded-xl border border-border bg-surface p-3"
        title="Oyunu başlamış çok oyunculu odalar. Birincil oda boyutu göstergesi."
      >
        <h2 className="font-semibold">Başlamış çok oyunculu odalar</h2>
        <p className="text-sm text-muted">
          Ortalama {formatDecimal(body.primaryRoomSize.average)} · Medyan{' '}
          {formatDecimal(body.primaryRoomSize.median)} · En sık{' '}
          {formatDecimal(body.primaryRoomSize.mostCommon)} · En büyük{' '}
          {formatDecimal(body.primaryRoomSize.maximum)}
        </p>
        <BarList caption="Başlamış oda boyutu" items={primary} />
      </article>
      <article
        className="rounded-xl border border-border bg-surface p-3"
        title="Oluşturulan bütün çok oyunculu odalar, başlamayanlar dahil."
      >
        <h2 className="font-semibold">Oluşturulan bütün çok oyunculu odalar</h2>
        <p className="text-sm text-muted">
          Ortalama {formatDecimal(body.allCreatedRoomSize.average)} · Medyan{' '}
          {formatDecimal(body.allCreatedRoomSize.median)} · En sık{' '}
          {formatDecimal(body.allCreatedRoomSize.mostCommon)} · En büyük{' '}
          {formatDecimal(body.allCreatedRoomSize.maximum)} · 1 kişilik{' '}
          {formatCount(body.allCreatedRoomSize.size1Rooms)}
        </p>
      </article>
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="mb-2 font-semibold">Çok oyunculu dönüşüm hunisi</h2>
        <BarList
          caption="Oda hunisi"
          items={[
            { label: 'Oluşan', value: body.funnel.created },
            { label: 'İki insan', value: body.funnel.twoHumans },
            { label: 'Başlayan', value: body.funnel.started },
            { label: 'Biten', value: body.funnel.completed },
            { label: 'Rövanş', value: body.funnel.rematch },
          ]}
        />
      </article>
    </>
  );
}

function GamesPanel({ search }: { search: string }) {
  const report = useReport<GameBody>(`/admin/api/games?${search}`);
  const body = report.data;
  if (body === null) return <Status loading={report.loading} error={report.error} empty={false} />;
  return (
    <>
      <Status loading={false} error={report.error} empty={body.started === 0} />
      <p className="col-span-full text-sm text-muted">
        Tamamlanan süre duvar saatidir ve duraklatmayı içerir. Duraklatma çıkarılmış süre
        tutulmuyor.
      </p>
      <Stat label="Başlayan" value={formatCount(body.started)} />
      <Stat label="Tamamlanan" value={formatCount(body.completed)} />
      <Stat label="Terk" value={formatCount(body.abandoned)} />
      <Stat label="Süren" value={formatCount(body.ongoing)} />
      <Stat
        label="Süre ortalama"
        value={formatDuration(body.durationMs.average)}
        hint="Tamamlanan oyunların duvar saati. Duraklatma dahildir."
      />
      <Stat
        label="Süre medyan"
        value={formatDuration(body.durationMs.median)}
        hint="Tamamlanan oyunların duvar saati. Duraklatma dahildir."
      />
      <Stat label="İlk bitiş ortalama" value={formatDuration(body.timeToFirstFinishMs.average)} />
      <Stat label="Tur ortalama" value={formatDecimal(body.rounds.average)} />
      <Stat
        label="Tamamlama oranı"
        value={formatPercent(body.completionRate)}
        hint="Tamamlanan / (tamamlanan + terk). Süren oyunlar dışarıdadır."
      />
      <Stat label="Terk oranı" value={formatPercent(body.abandonmentRate)} />
      <Stat
        label="Rövanş sayısı"
        value={formatCount(body.rematchCount)}
        hint="Başlangıç kohortunda ordinal 1’den büyük oyunlar. Bu bir oran değildir."
      />
      <Stat
        label="Rövanş oranı"
        value={formatPercent(body.rematchRate)}
        hint="Ardından rövanş gelen tamamlanmış oyun / tamamlanan. En fazla 1."
      />
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="mb-2 font-semibold">Başlangıç oyuncu sayısına göre süre</h2>
        {body.durationByStartingPlayers.length === 0 ? (
          <p className="text-sm text-muted">Bu aralıkta kayıt yok.</p>
        ) : (
          <ul className="text-sm">
            {body.durationByStartingPlayers.map((row) => (
              <li key={row.playerCount}>
                {formatCount(row.playerCount)} oyuncu · {formatCount(row.games)} oyun · ortalama{' '}
                {formatDuration(row.averageDurationMs)}
              </li>
            ))}
          </ul>
        )}
      </article>
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="font-semibold">Tek oyunculu tercihler</h2>
        <p className="text-sm text-muted">
          Oda {formatCount(body.soloPreferences.rooms)} · ortalama bot{' '}
          {formatDecimal(body.soloPreferences.averageBots)}
        </p>
        <p className="text-sm">
          Zorluk: kolay {formatCount(body.soloPreferences.difficulty.easy)}, normal{' '}
          {formatCount(body.soloPreferences.difficulty.normal)}, zor{' '}
          {formatCount(body.soloPreferences.difficulty.hard)}
        </p>
        <p className="text-sm">
          Hız: hızlı {formatCount(body.soloPreferences.speed.fast)}, normal{' '}
          {formatCount(body.soloPreferences.speed.normal)}, yavaş{' '}
          {formatCount(body.soloPreferences.speed.slow)}
        </p>
      </article>
      <TimerCard title="Normal tur" timer={body.timers.turn} />
      <TimerCard title="Tepki" timer={body.timers.reaction} />
      <TimerCard title="Değerlendirme" timer={body.timers.evaluation} />
    </>
  );
}

function TimerCard({ title, timer }: { title: string; timer: GameBody['timers']['turn'] }) {
  return (
    <article className="rounded-xl border border-border bg-surface p-3">
      <h2 className="font-semibold">{title}</h2>
      <p className="text-sm">Sınırsız {formatCount(timer.unlimited)}</p>
      <ul className="text-sm">
        {timer.values.map((row) => (
          <li key={row.ms}>
            {formatDuration(row.ms)} · {formatCount(row.games)}
          </li>
        ))}
      </ul>
    </article>
  );
}

function CardsPanel({ search }: { search: string }) {
  const report = useReport<CardBody>(`/admin/api/cards?${search}`);
  const body = report.data;
  if (body === null) return <Status loading={report.loading} error={report.error} empty={false} />;
  const effects = new Map<
    string,
    { human: CardBody['specials'][number] | null; bot: CardBody['specials'][number] | null }
  >();
  for (const row of body.specials) {
    const current = effects.get(row.effectId) ?? { human: null, bot: null };
    current[row.actorKind] = row;
    effects.set(row.effectId, current);
  }
  return (
    <>
      <Status loading={false} error={report.error} empty={body.startedGames === 0} />
      <article className="col-span-full rounded-xl border border-border bg-surface p-3">
        <h2 className="mb-2 font-semibold">Özel kartlar</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {[...effects.entries()].map(([effectId, row]) => (
            <li key={effectId}>
              <p className="font-semibold">{effectName(effectId as SpecialEffectId)}</p>
              <p>
                İnsan ham {formatCount(row.human?.rawPlays ?? 0)} · etkili{' '}
                {formatCount(row.human?.effectivePlays ?? 0)} · edinme{' '}
                {formatCount((row.human?.dealt ?? 0) + (row.human?.drawn ?? 0))} · ham/oyun{' '}
                {formatDecimal(row.human?.rawPerStartedGame ?? null)}
              </p>
              <p>
                Bot ham {formatCount(row.bot?.rawPlays ?? 0)} · etkili{' '}
                {formatCount(row.bot?.effectivePlays ?? 0)} · edinme{' '}
                {formatCount((row.bot?.dealt ?? 0) + (row.bot?.drawn ?? 0))}
              </p>
            </li>
          ))}
        </ul>
      </article>
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="font-semibold">Yorumlar</h2>
        <p className="text-sm">
          Katalog gönderimi {formatCount(body.comments.catalogComments)} · değerlendirilen{' '}
          {formatCount(body.comments.evaluatedSubmissions)} · kazanma{' '}
          {formatPercent(body.comments.winRate)}
        </p>
        <p className="text-sm text-muted">Yorum metni bazında gönderim sırası tutulmuyor.</p>
        <ul className="mt-2 text-sm">
          {body.wins
            .filter((win) => !win.custom)
            .map((win) => (
              <li key={`${win.contentId ?? ''}-${win.actorKind}-${String(win.flood)}`}>
                {win.text ?? win.contentId} · {win.actorKind === 'human' ? 'insan' : 'bot'} ·{' '}
                {formatCount(win.wins)} galibiyet{win.flood ? ' · Flood' : ''}
              </li>
            ))}
          {body.wins.some((win) => win.custom) ? (
            <li>Özel yorum galibiyeti metinsiz sayılır.</li>
          ) : null}
        </ul>
      </article>
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="font-semibold">Tweetler</h2>
        <p className="text-sm">
          Sunum {formatCount(body.tweets.presentations)} · değişim{' '}
          {formatCount(body.tweets.replacements)} · oran{' '}
          {formatPercent(body.tweets.replacementRate)}
        </p>
        <p className="text-sm text-muted">Tweet bazında değişim sırası tutulmuyor.</p>
        <ul className="mt-2 text-sm">
          {body.presentedTweets.map((tweet) => (
            <li key={tweet.contentId}>
              {tweet.text ?? tweet.contentId} · {formatCount(tweet.presentations)}
            </li>
          ))}
        </ul>
      </article>
      <Stat
        label="Saldırı zinciri"
        value={formatDecimal(body.attacks.averageChainLength)}
        hint={`${formatCount(body.attacks.resolvedChains)} çözülen zincir.`}
      />
      <Stat
        label="Linç Savar"
        value={formatCount(body.attacks.shieldCancellations)}
        hint="Kullanım ve başarılı iptal aynı sayıdır."
      />
      <article className="rounded-xl border border-border bg-surface p-3">
        <h2 className="font-semibold">Son Yorum</h2>
        <p className="text-sm">
          Fırsat {formatCount(body.sonYorum.opportunities)} · çağrı{' '}
          {formatCount(body.sonYorum.calls)} · kaçırma {formatCount(body.sonYorum.missed)} · ceza{' '}
          {formatCount(body.sonYorum.penalties)}
        </p>
        <p className="text-sm">
          İnsan fırsat {formatCount(body.sonYorum.human.opportunities)} · bot fırsat{' '}
          {formatCount(body.sonYorum.bot.opportunities)}
        </p>
      </article>
      <Stat
        label="Klavye Delikanlısı"
        value={`${formatCount(body.keyboard.human)} insan · ${formatCount(body.keyboard.bot)} bot`}
      />
      <Stat
        label="Flood kazanma"
        value={formatPercent(body.flood.winRate)}
        hint={`${formatCount(body.flood.wins)} / ${formatCount(body.flood.submissions)} gönderim.`}
      />
    </>
  );
}

function AppearancePanel() {
  return (
    <article className="rounded-xl border border-border bg-surface p-3">
      <h2 className="font-semibold">Görünüm tercihleri</h2>
      <p className="mt-2 text-sm text-muted">
        Tema, kar, ışık, süs, ses, ses aralığı, animasyon, sistemdeki azaltılmış hareket, varsayılan
        ayar ve yılbaşı temasından bağımsız süs kullanımı GA4 olaylarında durur. Bu pano o
        olaylardan yüzde üretmez. Değişiklik sıklığı da kişi sayısı değildir.
      </p>
      <p className="mt-2">
        <a
          className="underline"
          href="https://analytics.google.com/"
          rel="noreferrer"
          target="_blank"
        >
          GA4 raporları
        </a>
      </p>
    </article>
  );
}

function SystemPanel() {
  const [data, setData] = useState<SystemBody | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = (): void => {
      void adminFetch<SystemBody>('/admin/api/system')
        .then((body) => {
          if (alive) {
            setData(body);
            setError(null);
          }
        })
        .catch(() => {
          if (alive) setError('Rapor alınamadı.');
        });
    };
    load();
    const poll = new VisiblePoll(load, 15_000);
    poll.setVisible(true);
    return () => {
      alive = false;
      poll.stop();
    };
  }, []);
  if (error !== null) return <p role="alert">{error}</p>;
  if (data === null) return <p>Rapor hazırlanıyor…</p>;
  return (
    <>
      <p className="text-sm text-muted">
        Sayaçlar süreç açılınca sıfırlanır. Tarih filtresine uymaz. Süreç CPU’su ana makine CPU’su
        değildir. Hizmet kullanılabilirlik yüzdesi yok.
      </p>
      <Stat
        label="Süreç CPU"
        value={formatPercent(
          data.processCpuPercentOfOneCore === null ? null : data.processCpuPercentOfOneCore / 100,
        )}
        hint="Tek çekirdeğin yüzdesi. Ana makine kullanımı değildir."
      />
      <Stat
        label="Süreç bellek"
        value={formatCount(Math.round(data.processMemory.rssBytes / (1024 * 1024))) + ' MB'}
      />
      <Stat
        label="Havuz kullanımı"
        value={formatPercent(data.pool.utilization)}
        hint="node-pg havuzu. Postgres max_connections değildir."
      />
      <Stat label="Çalışma süresi" value={formatDuration(data.processUptimeSeconds * 1000)} />
      <Stat label="Soket" value={formatCount(data.sockets)} />
      <Stat label="Bağlı insan" value={formatCount(data.connectedHumanPlayers)} />
      <Stat label="Kabul edilen komut" value={formatCount(data.commands.accepted)} />
      <Stat label="Reddedilen komut" value={formatCount(data.commands.rejected)} />
      <Stat label="İç hata" value={formatCount(data.internalErrors)} />
      <Stat
        label="Yeniden bağlanma"
        value={`${formatCount(data.reconnects.attempts)} deneme · ${formatCount(data.reconnects.successes)} başarı · ${formatCount(data.reconnects.failures)} ret`}
      />
      <Stat label="Beklenmeyen kopma" value={formatCount(data.unexpectedDisconnects)} />
      <Stat label="Gecikme P50" value={formatLatency(data.latency.p50Ms)} />
      <Stat label="Gecikme P95" value={formatLatency(data.latency.p95Ms)} />
      <Stat label="Gecikme P99" value={formatLatency(data.latency.p99Ms)} />
    </>
  );
}

const CATEGORIES: Record<string, string> = {
  bug: 'Hata',
  card: 'Kart',
  feature: 'Özellik',
  content: 'İçerik',
  other: 'Diğer',
};

function FeedbackPanel({ search }: { search: string }) {
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState({ key: '', offset: 0 });
  const pageKey = `${search}|${category}`;
  const offset = page.key === pageKey ? page.offset : 0;
  const path = `/admin/api/feedback?${search}&category=${category}&limit=20&offset=${String(offset)}`;
  const report = useReport<FeedbackBody>(path);
  const body = report.data;
  if (body === null) return <Status loading={report.loading} error={report.error} empty={false} />;
  return (
    <article className="col-span-full rounded-xl border border-border bg-surface p-3">
      <div className="mb-3 flex flex-wrap gap-2">
        {['all', 'bug', 'card', 'feature', 'content', 'other'].map((id) => (
          <button
            key={id}
            className="btn-quiet"
            type="button"
            aria-pressed={category === id}
            onClick={() => {
              setCategory(id);
            }}
          >
            {id === 'all' ? 'Tümü' : CATEGORIES[id]}
          </button>
        ))}
      </div>
      <Status loading={false} error={report.error} empty={body.total === 0} />
      <ul className="flex flex-col gap-3">
        {body.items.map((item) => (
          <li key={item.id} className="border-t border-border pt-2">
            <p className="text-sm text-muted">
              {CATEGORIES[item.category] ?? item.category} · {formatUtcStamp(item.createdAt)} ·{' '}
              {item.email ?? 'E-posta yok'}
            </p>
            <p className="whitespace-pre-wrap">{item.message}</p>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <button
          className="btn-quiet"
          type="button"
          disabled={offset === 0}
          onClick={() => {
            setPage({ key: pageKey, offset: Math.max(0, offset - 20) });
          }}
        >
          Önceki
        </button>
        <button
          className="btn-quiet"
          type="button"
          disabled={offset + 20 >= body.total}
          onClick={() => {
            setPage({ key: pageKey, offset: offset + 20 });
          }}
        >
          Sonraki
        </button>
      </div>
    </article>
  );
}
