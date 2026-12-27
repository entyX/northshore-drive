/** The campaign's clock. A time is a number of game minutes since midnight of the first day. Runs in Node. */
export const HOUR = 60, DAY = 24 * HOUR;
/** Game minutes that pass in one real second: a whole day takes 12 real minutes. */
export const PACE = 2;
/** Day 0 is a Monday. */
const FIRST = Date.UTC(2026, 11, 7), DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayOf = (m) => Math.floor(m / DAY), hourOf = (m) => (((m % DAY) + DAY) % DAY) / HOUR;
export function timeText(m) { const t = Math.floor((((m + 1e-6) % DAY) + DAY) % DAY), h = Math.floor(t / HOUR); return `${h % 12 || 12}:${String(t % HOUR).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
export function dateText(m) { const d = new Date(FIRST + dayOf(m) * 864e5); return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; }
/** Minutes from `m` until the clock next shows `hour`. Never 0. */
export const until = (m, hour) => { const d = hour * HOUR - (((m % DAY) + DAY) % DAY); return d > 0 ? d : d + DAY; };
