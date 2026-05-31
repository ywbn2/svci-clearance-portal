const PH_TZ = 'Asia/Manila';
const PH_LOCALE = 'en-PH';

export const formatPhTime = (ts, options = { dateStyle: 'medium', timeStyle: 'short' }) => {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(PH_LOCALE, { ...options, timeZone: PH_TZ });
};

const phDayKey = (date) => {
  const parts = new Intl.DateTimeFormat(PH_LOCALE, {
    timeZone: PH_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find(p => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
};

export const timeAgo = (ts, now = Date.now()) => {
  if (!ts) return '—';

  const then = new Date(ts);
  if (Number.isNaN(then.getTime())) return '—';

  const diffSec = Math.floor((now - then.getTime()) / 1000);
  if (diffSec < 0) return formatPhTime(ts);

  if (diffSec < 45) return 'Just now';

  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(diffSec / 3600);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;

  const todayKey = phDayKey(new Date(now));
  const thenKey = phDayKey(then);
  const timeOnly = then.toLocaleString(PH_LOCALE, { timeZone: PH_TZ, timeStyle: 'short' });

  if (thenKey === todayKey) return `Today, ${timeOnly}`;

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (thenKey === phDayKey(yesterday)) return `Yesterday, ${timeOnly}`;

  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;

  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} week${weeks === 1 ? '' : 's'} ago`;

  return formatPhTime(ts);
};
