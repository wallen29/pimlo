import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';

export function Header({
  title,
  back,
  action,
  large,
  overline,
}: {
  title: string;
  back?: boolean;
  action?: ReactNode;
  /** Big serif title under the bar, for the main tabs. */
  large?: boolean;
  overline?: string;
}) {
  const navigate = useNavigate();
  return (
    <header className={large ? 'header large' : 'header'}>
      <div className="header-bar">
        {back ? (
          <button className="icon-btn" aria-label="Retour" onClick={() => navigate(-1)}>
            <Icon name="back" />
          </button>
        ) : (
          <span className="brand">Pimlo</span>
        )}
        {!large && <h1 className="header-title">{title}</h1>}
        <div className="header-action">{action}</div>
      </div>
      {large && (
        <div className="header-large">
          {overline && <p className="overline">{overline}</p>}
          <h1>{title}</h1>
        </div>
      )}
    </header>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  label: string;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="Moins" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        −
      </button>
      <span aria-live="polite">
        {value} <small>pers.</small>
      </span>
      <button type="button" aria-label="Plus" onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}

const ICONS: Record<string, string> = {
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5m0-15v15m0 0A1.5 1.5 0 0 0 6.5 21H19',
  calendar: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 10h16M8 3v4M16 3v4',
  cart: 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4.5-4.5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  shield: 'M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6zM9 12l2 2 4-4',
  jar: 'M8 3.5h8M9 3.5v2.2A3.5 3.5 0 0 0 6 9.2v9.3A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V9.2a3.5 3.5 0 0 0-3-3.5V3.5M6 12h12M6 16.5h12',
  star: 'M12 4l2.3 4.9 5.2.6-3.9 3.6 1 5.2L12 15.8l-4.6 2.5 1-5.2-3.9-3.6 5.2-.6z',
  camera: 'M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
};

export function Icon({ name, size = 22 }: { name: keyof typeof ICONS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function TabBar({ shoppingCount, pantryCount = 0 }: { shoppingCount: number; pantryCount?: number }) {
  const tabs = [
    { to: '/', label: 'Recettes', icon: 'book', end: true },
    { to: '/semaine', label: 'Planning', icon: 'calendar' },
    { to: '/courses', label: 'Courses', icon: 'cart', badge: shoppingCount },
    { to: '/placard', label: 'Placard', icon: 'jar', badge: pantryCount },
    { to: '/reglages', label: 'Réglages', icon: 'settings' },
  ];
  return (
    <nav className="tabbar" aria-label="Navigation principale">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => (isActive ? 'tab active' : 'tab')}>
          <span className="tab-icon">
            <Icon name={t.icon} />
            {t.badge ? <span className="badge">{t.badge}</span> : null}
          </span>
          <span>{t.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}
