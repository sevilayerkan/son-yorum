import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { PREFS_CHANGE_EVENT, readPrefs, type PrefStorage } from '../game/table/prefs';
import { useSeasonal } from './useSeasonal';

const BULB_COLORS = ['#ff6262', '#f7d56b', '#65e29a', '#6ab8ff', '#d995ff'] as const;

function store(read: () => Storage): PrefStorage | null {
  try {
    return read();
  } catch {
    return null;
  }
}

function cablePath(segments: number): string {
  return Array.from({ length: segments }, (_, index) => {
    const start = index === 0 ? 'M0 3 ' : '';
    return `${start}Q${index * 100 + 50} 28 ${(index + 1) * 100} 3`;
  }).join(' ');
}

function LightTile({ offset }: { offset: number }) {
  const bulbs = Array.from({ length: 8 }, (_, index) => {
    const x = 20 + index * 34;
    const t = (x % 100) / 100;
    return {
      x,
      y: 3 + 50 * t * (1 - t),
      rotate: (offset + index) % 2 === 0 ? -12 : 12,
      color: BULB_COLORS[(offset + index) % BULB_COLORS.length] ?? BULB_COLORS[0],
    };
  });
  return (
    <svg viewBox="0 0 300 42" width="300" height="42" preserveAspectRatio="xMidYMid meet">
      <path d={cablePath(3)} fill="none" stroke="#637b66" strokeWidth="2" />
      {bulbs.map((bulb) => (
        <g key={`${bulb.x}`} transform={`translate(${bulb.x} ${bulb.y}) rotate(${bulb.rotate})`}>
          <rect x="-3" y="0" width="6" height="5" rx="1" fill="#54695b" />
          <path
            d="M-4 5 Q-8 12 0 20 Q8 12 4 5Z"
            fill={bulb.color}
            style={{ filter: `drop-shadow(0 0 3px ${bulb.color})` }}
          />
        </g>
      ))}
    </svg>
  );
}

function Lights() {
  return (
    <div className="season-lights" aria-hidden="true">
      <div className="flex w-max">
        {Array.from({ length: 10 }, (_, index) => (
          <LightTile key={index} offset={index * 8} />
        ))}
      </div>
    </div>
  );
}

function Snow({ frozen }: { frozen: boolean }) {
  return (
    <div className={frozen ? 'season-snow is-static' : 'season-snow'} aria-hidden="true">
      {Array.from({ length: 28 }, (_, index) => (
        <i
          key={index}
          style={
            {
              left: `${(index * 37) % 100}%`,
              animationDuration: `${7 + (index % 8)}s`,
              animationDelay: `-${index % 9}s`,
              '--static': `${(index * 23) % 100}vh`,
            } as CSSProperties
          }
        >
          •
        </i>
      ))}
    </div>
  );
}

function TreeMark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 145" aria-hidden="true">
      <path d="M45 121h10v20H45" fill="#82583e" />
      <path
        d="M50 13L18 62H33L9 96H27L0 128H100L73 96H91L67 62H82Z"
        fill="#286347"
        stroke="#43855e"
        strokeWidth="2"
      />
      <path d="M50 0l4 9 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1Z" fill="#f4cf69" />
      {[
        { x: 39, y: 52, fill: BULB_COLORS[0] },
        { x: 61, y: 67, fill: BULB_COLORS[1] },
        { x: 25, y: 91, fill: BULB_COLORS[2] },
        { x: 72, y: 104, fill: BULB_COLORS[3] },
        { x: 48, y: 116, fill: BULB_COLORS[4] },
      ].map((ball) => (
        <circle key={`${ball.x}-${ball.y}`} cx={ball.x} cy={ball.y} r="5" fill={ball.fill} />
      ))}
    </svg>
  );
}

function SantaMark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 115" aria-hidden="true">
      <path d="M12 112Q12 77 50 77Q88 77 88 112" fill="#c53d48" />
      <circle cx="50" cy="53" r="31" fill="#f2c6a2" />
      <path d="M19 58Q22 101 50 104Q78 101 81 58Q65 76 50 68Q35 76 19 58" fill="#fff5e8" />
      <path d="M18 35Q17 0 52 3Q79 5 90 32L67 22L73 35Z" fill="#c53d48" />
      <rect x="15" y="30" width="61" height="12" rx="6" fill="#fff5e8" />
      <circle cx="90" cy="32" r="8" fill="#fff5e8" />
      <circle cx="39" cy="52" r="3" fill="#352727" />
      <circle cx="61" cy="52" r="3" fill="#352727" />
      <circle cx="50" cy="62" r="5" fill="#d68c79" />
    </svg>
  );
}

function Ornaments() {
  return (
    <div className="season-ornaments" aria-hidden="true">
      <TreeMark className="season-ornament season-tree" />
      <SantaMark className="season-ornament season-santa" />
    </div>
  );
}

/** Small homepage pair. Hidden from 80rem, where the fixed ornaments take over. */
export function HeroOrnament({ kind }: { kind: 'tree' | 'santa' }) {
  const { prefs } = useSeasonal();
  if (!prefs.decor) return null;
  return kind === 'tree' ? (
    <TreeMark className="hero-ornament" />
  ) : (
    <SantaMark className="hero-ornament" />
  );
}

function useMotionOn(): boolean {
  const [motionOn, setMotionOn] = useState(true);
  useEffect(() => {
    const sync = (): void => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const prefs = readPrefs(
        store(() => localStorage),
        store(() => sessionStorage),
        reduced,
      );
      const next = prefs.motionOn && !reduced;
      document.documentElement.dataset.motion = next ? 'on' : 'off';
      setMotionOn(next);
    };
    sync();
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    window.addEventListener(PREFS_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    media.addEventListener('change', sync);
    return () => {
      window.removeEventListener(PREFS_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
      media.removeEventListener('change', sync);
    };
  }, []);
  return motionOn;
}

/** Local decorations. They are not part of the room state. */
export function SeasonalLayer() {
  const { prefs } = useSeasonal();
  const location = useLocation();
  const motionOn = useMotionOn();
  const playing = location.pathname.endsWith('/play');
  return (
    <>
      {prefs.lights ? <Lights /> : null}
      {prefs.snow ? <Snow frozen={!motionOn} /> : null}
      {prefs.decor && !playing ? <Ornaments /> : null}
    </>
  );
}

/** Short non-blocking pieces. Pointer events pass through. */
export function FestiveBurst({ active }: { active: boolean }) {
  const { prefs } = useSeasonal();
  if (!active || !prefs.decor) return null;
  return (
    <div className="festive-burst" aria-hidden="true">
      {Array.from({ length: 16 }, (_, index) => (
        <i
          key={index}
          style={{
            left: `${(index * 17) % 100}%`,
            background: BULB_COLORS[index % BULB_COLORS.length],
            animationDelay: `${index * 40}ms`,
          }}
        />
      ))}
    </div>
  );
}
