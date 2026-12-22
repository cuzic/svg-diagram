// Clock times of a day as 'H:MM' (ADR 0125 D3): read into minutes, and a number of minutes written as a duration. Pure.
// A time runs from 0:00 to 47:59: past 24 is the next day ('25:10' is 1:10 the next morning), for a route that runs through the night.

const CLOCK = /^(\d{1,2}):([0-5]\d)$/;

/** The minutes since 0:00 of 'H:MM' or 'HH:MM' (0:00 to 47:59), or undefined when it is not such a time. */
export function parseClock(text: unknown): number | undefined {
  if (typeof text !== 'string') return undefined;
  const m = CLOCK.exec(text);
  if (!m) return undefined;
  const h = Number(m[1]), min = Number(m[2]);
  return h > 47 ? undefined : h * 60 + min;
}

/** A duration in minutes as words: '2時間20分', '40分', '3時間' (ja) or '2 h 20 min', '40 min', '3 h' (en). 0 is ''. */
export function formatDuration(minutes: number, lang: 'ja' | 'en' = 'ja'): string {
  if (minutes <= 0) return '';
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (lang === 'en') return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
  return `${h ? `${h}時間` : ''}${m ? `${m}分` : ''}`;
}
