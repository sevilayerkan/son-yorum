import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { AnalyticsHost } from './analytics/AnalyticsConsent';
import { ThemeSync } from './theme/ThemePicker';
import { SeasonalLayer } from './theme/SeasonalLayer';
import { Link, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import { GameProvider, LEFT_ROOM_MESSAGE, useGame } from './game/GameContext';
import { AppRouter } from './site/AppRouter';
import { PageMeta } from './site/PageMeta';
import { SupportBox } from './site/SupportBox';
import { observeRoom } from './game/table/dealWitness';
import { loadSession } from './game/session';
import { AboutPage } from './pages/AboutPage';
import { CardsPage } from './pages/CardsPage';
import { ChangelogPage } from './pages/ChangelogPage';
import { ContactPage } from './pages/ContactPage';
import { CreatePage } from './pages/CreatePage';
import { FaqPage } from './pages/FaqPage';
import { HomePage } from './pages/HomePage';
import { JoinPage } from './pages/JoinPage';
import { LobbyPage } from './pages/LobbyPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlayPage } from './pages/PlayPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ResultsPage } from './pages/ResultsPage';
import { RulesPage } from './pages/RulesPage';
import { SoloPage } from './pages/SoloPage';
import { TermsPage } from './pages/TermsPage';
import { t, useLanguage } from './i18n';

// Compared in place so the bundler drops the admin chunk from the itch.io package.
const AdminApp =
  import.meta.env.MODE === 'itch'
    ? null
    : lazy(() => import('./admin/AdminApp').then((module) => ({ default: module.AdminApp })));

const SoundLabPage = import.meta.env.DEV
  ? lazy(() =>
      import('./pages/dev/SoundLabPage').then((module) => ({ default: module.SoundLabPage })),
    )
  : null;

const GameFeelPage = import.meta.env.DEV
  ? lazy(() =>
      import('./pages/dev/GameFeelPage').then((module) => ({ default: module.GameFeelPage })),
    )
  : null;

function ConnectedApp({ children }: { children: ReactNode }) {
  return (
    <GameProvider>
      <AnalyticsHost />
      {children}
    </GameProvider>
  );
}

function RoomGate({ children }: { children: ReactNode }) {
  const { code } = useParams();
  const { room, closed, notice, resume } = useGame();
  const navigate = useNavigate();

  useEffect(() => {
    if (!code) return;
    const session = loadSession(code);
    if (!session) {
      void navigate(`/join?code=${code}`);
      return;
    }
    void resume(session.roomCode, session.token);
  }, [code, navigate, resume]);

  if (closed) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6">
        <p>{t(closed)}</p>
        <Link to="/" className="btn-primary">
          {t('Ana sayfa')}
        </Link>
        {closed === LEFT_ROOM_MESSAGE ? <SupportBox /> : null}
      </main>
    );
  }
  if (!code || room?.code !== code) {
    return <p className="p-8 text-muted">{notice ?? t('Odaya bağlanılıyor…')}</p>;
  }
  return children;
}

function RoomRedirect() {
  const { room } = useGame();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!room) return;
    observeRoom(room.code, room.status);
    const base = `/room/${room.code}`;
    const onPlay = location.pathname.endsWith('/play');
    const onResults = location.pathname.endsWith('/results');
    if (room.status === 'playing' && !onPlay) void navigate(`${base}/play`);
    else if (room.status === 'finished' && !onResults) void navigate(`${base}/results`);
    else if (room.status === 'lobby' && (onPlay || onResults)) void navigate(base);
  }, [room, location.pathname, navigate]);

  return null;
}

function RoomLayout() {
  return (
    <RoomGate>
      <RoomRedirect />
      <Outlet />
    </RoomGate>
  );
}

export function App() {
  // A language change re-renders the whole tree, so plain t() calls stay current.
  useLanguage();
  return (
    <AppRouter>
      <PageMeta />
      <ThemeSync />
      <SeasonalLayer />
      <Routes>
        {SoundLabPage ? (
          <Route
            path="/dev/sounds"
            element={
              <Suspense
                fallback={<p className="p-8 text-muted">{t('Ses laboratuvarı açılıyor…')}</p>}
              >
                <SoundLabPage />
              </Suspense>
            }
          />
        ) : null}
        {GameFeelPage ? (
          <Route
            path="/dev/game-feel"
            element={
              <Suspense
                fallback={
                  <p className="p-8 text-muted">{t('Oyun hissi laboratuvarı açılıyor…')}</p>
                }
              >
                <GameFeelPage />
              </Suspense>
            }
          />
        ) : null}
        {AdminApp ? (
          <Route
            path="/admin"
            element={
              <Suspense
                fallback={<main className="p-8 text-muted">{t('Rapor hazırlanıyor…')}</main>}
              >
                <AdminApp />
              </Suspense>
            }
          />
        ) : null}
        <Route
          element={
            <ConnectedApp>
              <Outlet />
            </ConnectedApp>
          }
        >
          <Route path="/" element={<HomePage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/cards" element={<CardsPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/changelog" element={<ChangelogPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/solo" element={<SoloPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/room/:code" element={<RoomLayout />}>
            <Route index element={<LobbyPage />} />
            <Route path="play" element={<PlayPage />} />
            <Route path="results" element={<ResultsPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AppRouter>
  );
}
