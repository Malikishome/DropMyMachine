import { useEffect, useState } from 'react';
import {
  filterByTab,
  groupByDay,
  isInAppLink,
  presentation,
  relativeTime,
} from '../notificationFormat.js';

const TONE_CLASSES = {
  success: 'bg-tile-success-bg text-tile-success-ink',
  info: 'bg-tile-info-bg text-tile-info-ink',
  warn: 'bg-tile-warn-bg text-tile-warn-ink',
  neutral: 'bg-tile-neutral-bg text-tile-neutral-ink',
};

const ICON_PATHS = {
  check: (
    <>
      <path d="M2 12.5l4.5 4.5L15 8.5" />
      <path d="M11 16.5l.5.5L20 8.5" />
    </>
  ),
  message: <path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  pin: (
    <>
      <path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15.5 6 9z" />
      <path d="M10.2 20.5a2 2 0 0 0 3.6 0" />
    </>
  ),
};

function Icon({ name, className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {ICON_PATHS[name] ?? ICON_PATHS.bell}
    </svg>
  );
}

function NotificationItem({ item, now, onOpen }) {
  const { tone, icon, actionLabel } = presentation(item.type);
  return (
    <li className="relative flex gap-3 px-4 py-3">
      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-tile ${TONE_CLASSES[tone]}`}>
        <Icon name={icon} className="h-[18px] w-[18px]" />
      </div>
      <div className="min-w-0 flex-1">
        <div className={`text-sm font-semibold leading-tight ${item.read ? 'text-muted' : 'text-text'}`}>{item.title}</div>
        <div className="mt-0.5 text-[13px] leading-[1.4] text-muted">{item.body}</div>
        <div className="mt-1 text-[11px] leading-[13px] text-faint">{relativeTime(item.created_at, now)}</div>
        {isInAppLink(item.link) && (
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="mt-1.5 inline-flex gap-1 text-[13px] font-semibold leading-4 text-text hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {actionLabel} <span aria-hidden="true">&#8594;</span>
          </button>
        )}
      </div>
      {!item.read && (
        <span className="absolute right-4 top-3 rounded-full bg-pill-new-bg px-2 py-0.5 text-[11px] text-pill-new-ink">
          New
        </span>
      )}
    </li>
  );
}

function Message({ title, children }) {
  return (
    <div className="px-4 py-8 text-center">
      <Icon name="bell" className="mx-auto h-10 w-10 text-faint" />
      <div className="mt-2 text-sm font-semibold text-text">{title}</div>
      <div className="mt-0.5 text-[13px] text-muted">{children}</div>
    </div>
  );
}

function PanelBody({ notifications, loaded, loading, error, onRetry, onOpenItem, tab, now }) {
  if (!loaded && error) {
    return (
      <Message title="Couldn't load activity">
        <p>{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-control bg-accent px-3 py-1.5 text-sm text-accent-ink hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Retry
        </button>
      </Message>
    );
  }
  if (!loaded) {
    return <p className="px-4 py-8 text-center text-sm text-muted">{loading ? 'Loading activity...' : ''}</p>;
  }
  if (notifications.length === 0) {
    return <Message title="Nothing here yet">Accepted requests, messages and new matches will show up here.</Message>;
  }
  const groups = groupByDay(filterByTab(notifications, tab), now);
  if (groups.length === 0) {
    return <Message title="No unread notifications">You are all caught up.</Message>;
  }
  return groups.map((group) => (
    <section key={group.label}>
      <h3 className="px-4 pb-1 pt-3 text-[11px] font-semibold leading-[13px] uppercase tracking-[0.06em] text-faint">{group.label}</h3>
      <ul className="divide-y divide-border">
        {group.items.map((item) => (
          <NotificationItem key={item.id} item={item} now={now} onOpen={onOpenItem} />
        ))}
      </ul>
    </section>
  ));
}

function NotificationPanel({ notifications, unreadCount, loaded, loading, error, onRetry, onMarkAll, onOpenItem }) {
  const [tab, setTab] = useState('all');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const tabClass = (name) =>
    `rounded-full px-2.5 py-1 text-[13px] leading-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
      tab === name ? 'bg-pill-new-bg text-pill-new-ink' : 'text-muted hover:text-text'
    }`;

  return (
    <div
      role="dialog"
      aria-label="Activity"
      className="absolute right-0 top-full z-20 mt-2 w-[400px] overflow-hidden rounded-card border border-border bg-surface shadow-pop"
    >
      <div className="border-b border-border px-4 pb-3 pt-4">
        <h2 className="text-lg font-semibold leading-tight text-text">Activity</h2>
        <p className="mt-0.5 text-xs leading-[14px] text-muted">Stay up to date with DropMyMachine</p>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" aria-pressed={tab === 'all'} onClick={() => setTab('all')} className={tabClass('all')}>
            All activity
          </button>
          <button type="button" aria-pressed={tab === 'unread'} onClick={() => setTab('unread')} className={tabClass('unread')}>
            Unread ({unreadCount})
          </button>
          <button
            type="button"
            onClick={onMarkAll}
            className="ml-auto text-xs leading-4 text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Mark all as read
          </button>
        </div>
      </div>
      <div className="max-h-[440px] overflow-auto">
        <PanelBody
          notifications={notifications}
          loaded={loaded}
          loading={loading}
          error={error}
          onRetry={onRetry}
          onOpenItem={onOpenItem}
          tab={tab}
          now={now}
        />
      </div>
      {loaded && notifications.length > 0 && unreadCount === 0 && (
        <div className="border-t border-border p-3 text-center text-xs text-muted">You&apos;re all caught up!</div>
      )}
    </div>
  );
}

export default NotificationPanel;
