import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../useNotifications.js';
import { badgeText, isInAppLink } from '../notificationFormat.js';
import NotificationPanel from './NotificationPanel.jsx';

function NotificationBell({ authFetch }) {
  const [ringing, setRinging] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const buttonRef = useRef(null);
  const navigate = useNavigate();
  const { notifications, unreadCount, loaded, loading, error, refresh, markRead, markAllRead } = useNotifications(authFetch, {
    onNewUnread: () => setRinging(true),
  });
  const badge = badgeText(unreadCount);
  const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';

  useEffect(() => {
    if (!open) return undefined;
    // The bell sits inside the wrapper, so its own click is never "outside" and cannot close then reopen.
    const handlePointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleClick = () => {
    setRinging(true);
    setOpen((current) => !current);
  };

  const handleOpenItem = (item) => {
    if (!isInAppLink(item.link)) return;
    markRead(item.id);
    setOpen(false);
    navigate(item.link);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleClick}
        className={`relative grid h-9 w-9 place-items-center rounded-control border bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          open ? 'border-accent' : 'border-border'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          onAnimationEnd={() => setRinging(false)}
          className={`h-5 w-5 origin-[50%_10%] text-text ${ringing ? 'animate-bell-shake' : ''}`}
        >
          <path d="M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15.5 6 9z" />
          <path d="M10.2 20.5a2 2 0 0 0 3.6 0" />
        </svg>
        {badge && (
          <span className="absolute -bottom-2.5 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-badge-bg px-[5px] text-[11px] font-semibold text-badge-ink">
            {badge}
          </span>
        )}
      </button>
      {open && (
        <NotificationPanel
          notifications={notifications}
          unreadCount={unreadCount}
          loaded={loaded}
          loading={loading}
          error={error}
          onRetry={refresh}
          onMarkAll={markAllRead}
          onOpenItem={handleOpenItem}
        />
      )}
    </div>
  );
}

export default NotificationBell;
