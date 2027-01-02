import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, MemoryRouter, useLocation } from 'react-router';
import { ITCH_BUILD } from './build';

const LAST_PATH = 'son-yorum:itch-path';

/** Only a room is worth returning to after a reload; anything else starts at the home page. */
export function startPath(stored: string | null): string {
  return stored !== null && /^\/room\/[A-Z0-9]+(\/|$)/.test(stored) ? stored : '/';
}

function readLastPath(): string | null {
  try {
    return sessionStorage.getItem(LAST_PATH);
  } catch {
    return null;
  }
}

function RememberPath() {
  const { pathname } = useLocation();
  useEffect(() => {
    try {
      sessionStorage.setItem(LAST_PATH, pathname);
    } catch {
      // Without storage a reload starts at the home page.
    }
  }, [pathname]);
  return null;
}

/** itch.io owns the address bar and the folder, so that package keeps its route in memory. */
export function AppRouter({ children }: { children: ReactNode }) {
  if (!ITCH_BUILD) return <BrowserRouter>{children}</BrowserRouter>;
  return (
    <MemoryRouter initialEntries={[startPath(readLastPath())]}>
      <RememberPath />
      {children}
    </MemoryRouter>
  );
}
