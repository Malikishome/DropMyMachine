const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const PRESENTATION = {
  request_accepted: { tone: 'success', icon: 'check', actionLabel: 'View request' },
  new_message: { tone: 'info', icon: 'message', actionLabel: 'Open conversation' },
  new_match: { tone: 'warn', icon: 'pin', actionLabel: 'Explore location' },
};

const FALLBACK_PRESENTATION = { tone: 'neutral', icon: 'bell', actionLabel: 'View' };

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// new Date(null) is the 1970 epoch, not an invalid date, so missing values are rejected first.
function timeOf(value) {
  if (value == null || value === '') return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function startOfDay(date, offsetDays = 0) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offsetDays).getTime();
}

export function sortNewestFirst(list = []) {
  return [...list].sort((a, b) => (timeOf(b.created_at) ?? 0) - (timeOf(a.created_at) ?? 0));
}

export function groupByDay(list = [], now = new Date()) {
  const today = startOfDay(now);
  const yesterday = startOfDay(now, -1);
  const groups = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Earlier', items: [] },
  ];
  for (const item of sortNewestFirst(list)) {
    const time = timeOf(item.created_at);
    if (time !== null && time >= today) groups[0].items.push(item);
    else if (time !== null && time >= yesterday) groups[1].items.push(item);
    else groups[2].items.push(item);
  }
  return groups.filter((group) => group.items.length > 0);
}

function clockTime(date) {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}

function plural(count, unit) {
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

export function relativeTime(createdAt, now = new Date()) {
  const time = timeOf(createdAt);
  if (time === null) return '';
  const date = new Date(time);
  const elapsed = now.getTime() - time;

  if (elapsed < MINUTE) return 'Just now';
  if (elapsed < HOUR) return plural(Math.floor(elapsed / MINUTE), 'minute');
  if (time >= startOfDay(now)) return plural(Math.floor(elapsed / HOUR), 'hour');
  if (time >= startOfDay(now, -1)) return `Yesterday at ${clockTime(date)}`;

  const monthDay = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return date.getFullYear() === now.getFullYear() ? monthDay : `${monthDay}, ${date.getFullYear()}`;
}

export function filterByTab(list = [], tab = 'all') {
  return tab === 'unread' ? list.filter((item) => !item.read) : list;
}

export function presentation(type) {
  return Object.hasOwn(PRESENTATION, type) ? PRESENTATION[type] : FALLBACK_PRESENTATION;
}

export function badgeText(count) {
  if (!Number.isFinite(count) || count < 1) return '';
  return count > 99 ? '99+' : String(Math.floor(count));
}

// Returns the same object when nothing changes so callers can skip the request.
export function markReadLocal(state, id) {
  if (!state.notifications.some((item) => item.id === id && !item.read)) return state;
  return {
    notifications: state.notifications.map((item) => (item.id === id ? { ...item, read: true } : item)),
    unreadCount: Math.max(0, state.unreadCount - 1),
  };
}

export function markAllReadLocal(state) {
  if (state.unreadCount === 0 && state.notifications.every((item) => item.read)) return state;
  return {
    notifications: state.notifications.map((item) => (item.read ? item : { ...item, read: true })),
    unreadCount: 0,
  };
}

// A null previous is the first load: rows already there must not ring the bell.
export function hasNewUnread(previous, next = []) {
  if (!previous) return false;
  const known = new Set(previous.map((item) => item.id));
  return next.some((item) => !item.read && !known.has(item.id));
}

export function isInAppLink(link) {
  return typeof link === 'string' && link.startsWith('/') && !link.startsWith('//') && !link.includes('\\');
}
