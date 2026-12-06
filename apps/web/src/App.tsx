import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import { GameProvider, useGame } from './game/GameContext';
import { loadSession } from './game/session';
import { CreatePage } from './pages/CreatePage';
import { HomePage } from './pages/HomePage';
import { JoinPage } from './pages/JoinPage';
import { LobbyPage } from './pages/LobbyPage';
import { PlayPage } from './pages/PlayPage';
import { ResultsPage } from './pages/ResultsPage';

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
        <p>{closed}</p>
        <Link to="/" className="btn-primary">
          Ana sayfa
        </Link>
      </main>
    );
  }
  if (!code || room?.code !== code) {
    return <p className="p-8 text-neutral-300">{notice ?? 'Odaya bağlanılıyor…'}</p>;
  }
  return children;
}

function RoomRedirect() {
  const { room } = useGame();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!room) return;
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
  return (
    <GameProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/room/:code" element={<RoomLayout />}>
            <Route index element={<LobbyPage />} />
            <Route path="play" element={<PlayPage />} />
            <Route path="results" element={<ResultsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </GameProvider>
  );
}
