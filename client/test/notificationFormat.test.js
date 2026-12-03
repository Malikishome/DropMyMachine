import { describe, expect, it } from 'vitest';
import {
  badgeText,
  filterByTab,
  groupByDay,
  hasNewUnread,
  isInAppLink,
  markAllReadLocal,
  markReadLocal,
  presentation,
  relativeTime,
  sortNewestFirst,
} from '../src/notificationFormat.js';

// Built from local parts so the tests do not depend on the machine's time zone.
const NOW = new Date(2026, 11, 2, 14, 30, 0);
const at = (y, m, d, h = 12, min = 0) => new Date(y, m, d, h, min).toISOString();
const row = (id, created_at, read = false) => ({ id, created_at, read, type: 'request_accepted' });

describe('sortNewestFirst', () => {
  it('orders newest first without mutating the input', () => {
    const list = [row('a', at(2026, 11, 1)), row('b', at(2026, 11, 2)), row('c', at(2026, 10, 20))];
    const sorted = sortNewestFirst(list);
    expect(sorted.map((r) => r.id)).toEqual(['b', 'a', 'c']);
    expect(list.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('handles an empty or missing list', () => {
    expect(sortNewestFirst([])).toEqual([]);
    expect(sortNewestFirst()).toEqual([]);
  });
});

describe('groupByDay', () => {
  it('returns no groups for an empty list', () => {
    expect(groupByDay([], NOW)).toEqual([]);
  });

  it('groups into Today, Yesterday and Earlier, newest first, omitting empty groups', () => {
    const list = [
      row('old', at(2026, 10, 20)),
      row('today-early', at(2026, 11, 2, 1)),
      row('yday', at(2026, 11, 1, 23)),
      row('today-late', at(2026, 11, 2, 14)),
    ];
    const groups = groupByDay(list, NOW);
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday', 'Earlier']);
    expect(groups[0].items.map((r) => r.id)).toEqual(['today-late', 'today-early']);
    expect(groups[1].items.map((r) => r.id)).toEqual(['yday']);
    expect(groups[2].items.map((r) => r.id)).toEqual(['old']);
  });

  it('puts midnight itself in the new day and one minute before in the previous day', () => {
    const list = [row('midnight', at(2026, 11, 2, 0, 0)), row('before', at(2026, 11, 1, 23, 59))];
    const groups = groupByDay(list, NOW);
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday']);
    expect(groups[0].items[0].id).toBe('midnight');
    expect(groups[1].items[0].id).toBe('before');
  });

  it('treats a future timestamp as Today and an invalid one as Earlier', () => {
    const groups = groupByDay([row('future', at(2026, 11, 3)), row('bad', 'nope')], NOW);
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Earlier']);
  });

  it('does not mutate the input', () => {
    const list = [row('a', at(2026, 11, 1)), row('b', at(2026, 11, 2))];
    groupByDay(list, NOW);
    expect(list.map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('relativeTime', () => {
  it('says Just now under a minute, including a slightly future timestamp', () => {
    expect(relativeTime(at(2026, 11, 2, 14, 30), NOW)).toBe('Just now');
    expect(relativeTime(at(2026, 11, 2, 14, 31), NOW)).toBe('Just now');
  });

  it('counts minutes with correct pluralisation', () => {
    expect(relativeTime(at(2026, 11, 2, 14, 29), NOW)).toBe('1 minute ago');
    expect(relativeTime(at(2026, 11, 2, 14, 0), NOW)).toBe('30 minutes ago');
  });

  it('counts hours earlier the same day', () => {
    expect(relativeTime(at(2026, 11, 2, 13, 0), NOW)).toBe('1 hour ago');
    expect(relativeTime(at(2026, 11, 2, 9, 0), NOW)).toBe('5 hours ago');
  });

  it('uses minutes across midnight when under an hour, then Yesterday at after that', () => {
    const justAfterMidnight = new Date(2026, 11, 2, 0, 10);
    expect(relativeTime(at(2026, 11, 1, 23, 50), justAfterMidnight)).toBe('20 minutes ago');
    expect(relativeTime(at(2026, 11, 1, 22, 0), justAfterMidnight)).toBe('Yesterday at 10:00 PM');
  });

  it('formats yesterday with a 12 hour clock', () => {
    expect(relativeTime(at(2026, 11, 1, 15, 45), NOW)).toBe('Yesterday at 3:45 PM');
    expect(relativeTime(at(2026, 11, 1, 0, 5), NOW)).toBe('Yesterday at 12:05 AM');
    expect(relativeTime(at(2026, 11, 1, 12, 0), NOW)).toBe('Yesterday at 12:00 PM');
  });

  it('uses a short date for older rows and adds the year across years', () => {
    expect(relativeTime(at(2026, 10, 28), NOW)).toBe('Nov 28');
    expect(relativeTime(at(2025, 11, 30), NOW)).toBe('Dec 30, 2025');
  });

  it('returns an empty string for an unparseable or missing date', () => {
    expect(relativeTime('not a date', NOW)).toBe('');
    expect(relativeTime(undefined, NOW)).toBe('');
    expect(relativeTime(null, NOW)).toBe('');
  });
});

describe('filterByTab', () => {
  const list = [row('a', at(2026, 11, 2), false), row('b', at(2026, 11, 2), true)];

  it('returns everything for the all tab and only unread for the unread tab', () => {
    expect(filterByTab(list, 'all')).toHaveLength(2);
    expect(filterByTab(list, 'unread').map((r) => r.id)).toEqual(['a']);
  });

  it('falls back to everything for an unknown tab and handles an empty list', () => {
    expect(filterByTab(list, 'other')).toHaveLength(2);
    expect(filterByTab([], 'unread')).toEqual([]);
  });
});

describe('presentation', () => {
  it('maps each known type', () => {
    expect(presentation('request_accepted')).toEqual({ tone: 'success', icon: 'check', actionLabel: 'View request' });
    expect(presentation('new_message')).toEqual({ tone: 'info', icon: 'message', actionLabel: 'Open conversation' });
    expect(presentation('new_match')).toEqual({ tone: 'warn', icon: 'pin', actionLabel: 'Explore location' });
  });

  it('falls back to neutral for an unknown, missing or prototype-named type', () => {
    for (const type of ['request_declined', undefined, null, 'constructor', 'toString']) {
      expect(presentation(type).tone).toBe('neutral');
    }
  });
});

describe('badgeText', () => {
  it('is empty for zero and invalid counts', () => {
    expect(badgeText(0)).toBe('');
    expect(badgeText(-3)).toBe('');
    expect(badgeText(undefined)).toBe('');
    expect(badgeText(NaN)).toBe('');
  });

  it('shows the number up to 99 and caps above it', () => {
    expect(badgeText(7)).toBe('7');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
  });
});

describe('markReadLocal', () => {
  const state = {
    notifications: [row('a', at(2026, 11, 2), false), row('b', at(2026, 11, 2), true)],
    unreadCount: 3,
  };

  it('marks an unread row read and lowers the count', () => {
    const next = markReadLocal(state, 'a');
    expect(next.notifications[0].read).toBe(true);
    expect(next.unreadCount).toBe(2);
    expect(state.notifications[0].read).toBe(false);
  });

  it('returns the same object for an already read or unknown id', () => {
    expect(markReadLocal(state, 'b')).toBe(state);
    expect(markReadLocal(state, 'zzz')).toBe(state);
  });

  it('never takes the count below zero', () => {
    const stale = { notifications: [row('a', at(2026, 11, 2), false)], unreadCount: 0 };
    expect(markReadLocal(stale, 'a').unreadCount).toBe(0);
  });
});

describe('markAllReadLocal', () => {
  it('marks every row read and zeroes the count, including unread rows beyond the page', () => {
    const state = { notifications: [row('a', at(2026, 11, 2), false), row('b', at(2026, 11, 2), true)], unreadCount: 30 };
    const next = markAllReadLocal(state);
    expect(next.notifications.every((r) => r.read)).toBe(true);
    expect(next.unreadCount).toBe(0);
  });

  it('returns the same object when nothing is unread, including an empty list', () => {
    const empty = { notifications: [], unreadCount: 0 };
    const allRead = { notifications: [row('a', at(2026, 11, 2), true)], unreadCount: 0 };
    expect(markAllReadLocal(empty)).toBe(empty);
    expect(markAllReadLocal(allRead)).toBe(allRead);
  });
});

describe('hasNewUnread', () => {
  const a = row('a', at(2026, 11, 2), false);
  const b = row('b', at(2026, 11, 2), false);

  it('is false on the first load', () => {
    expect(hasNewUnread(null, [a, b])).toBe(false);
    expect(hasNewUnread(undefined, [a])).toBe(false);
  });

  it('is false when nothing changed', () => {
    expect(hasNewUnread([a], [a])).toBe(false);
  });

  it('is true for a new unread row', () => {
    expect(hasNewUnread([a], [b, a])).toBe(true);
  });

  it('is false for a new row that is already read, a row that became read, or a removed row', () => {
    expect(hasNewUnread([a], [{ ...b, read: true }, a])).toBe(false);
    expect(hasNewUnread([a], [{ ...a, read: true }])).toBe(false);
    expect(hasNewUnread([a, b], [a])).toBe(false);
  });

  it('is false when the list was empty and stays empty', () => {
    expect(hasNewUnread([], [])).toBe(false);
    expect(hasNewUnread([], [a])).toBe(true);
  });
});

describe('isInAppLink', () => {
  it('accepts an in-app path', () => {
    expect(isInAppLink('/dashboard')).toBe(true);
    expect(isInAppLink('/dashboard/browse?x=1')).toBe(true);
  });

  it('rejects protocol-relative, backslash, absolute and non-string values', () => {
    for (const link of ['//evil.com', '/\\evil', 'https://x', 'dashboard', '', null, undefined, 42]) {
      expect(isInAppLink(link)).toBe(false);
    }
  });
});
