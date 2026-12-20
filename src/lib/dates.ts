/**
 * Local calendar date helpers (never uses UTC toISOString().slice(0,10) so late-night US orders stay on the right day).
 */
export function getLocalDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(isoDate: string, days: number): string {
  const dt = parseLocalDate(isoDate);
  dt.setDate(dt.getDate() + days);
  return getLocalDateISO(dt);
}

export function getWeekRange(anchorISO: string): { start: string; end: string } {
  const dt = parseLocalDate(anchorISO);
  const day = dt.getDay(); // 0=Sun, 1=Mon...
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(dt);
  mon.setDate(dt.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return { start: getLocalDateISO(mon), end: getLocalDateISO(sun) };
}

export function getMonthRange(anchorISO: string): { start: string; end: string } {
  const dt = parseLocalDate(anchorISO);
  const first = new Date(dt.getFullYear(), dt.getMonth(), 1, 12);
  const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0, 12);
  return { start: getLocalDateISO(first), end: getLocalDateISO(last) };
}

export function listDaysInRange(startISO: string, endISO: string): string[] {
  const days: string[] = [];
  let cursor = startISO;
  let guard = 0;
  while (cursor <= endISO && guard < 40) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return days;
}

const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function formatShortDate(isoDate: string): string {
  const dt = parseLocalDate(isoDate);
  return `${WEEKDAYS_SHORT[dt.getDay()]} ${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}`;
}

export function formatRelativeDateLabel(isoDate: string): string {
  const today = getLocalDateISO();
  const tomorrow = addDays(today, 1);
  const yesterday = addDays(today, -1);

  if (isoDate === today) return `Hoy · ${formatShortDate(isoDate)}`;
  if (isoDate === tomorrow) return `Mañana · ${formatShortDate(isoDate)}`;
  if (isoDate === yesterday) return `Ayer · ${formatShortDate(isoDate)}`;
  return formatShortDate(isoDate);
}

export function formatWeekdayShort(isoDate: string): string {
  const dt = parseLocalDate(isoDate);
  return WEEKDAYS_SHORT[dt.getDay()];
}

export function formatTimeShort(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  return dt.toLocaleTimeString('es-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Converts a UTC ISO timestamp (e.g. orders.created_at) into the phone's local calendar date (YYYY-MM-DD).
 */
export function getLocalDateFromTimestamp(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return getLocalDateISO();
  return getLocalDateISO(dt);
}

/**
 * Formats a UTC ISO timestamp into a compact Spanish date + time string in the phone's local timezone.
 * Example: "Sáb 19 Dic · 6:13 p. m."
 */
export function formatLocalDateTime(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '';
  const datePart = `${WEEKDAYS_SHORT[dt.getDay()]} ${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}`;
  const timePart = dt.toLocaleTimeString('es-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

/**
 * Formats a day group header label based on the phone's local calendar ("Hoy · Sáb 20 Dic", "Ayer · Vie 19 Dic", or "Jue 18 Dic").
 */
export function formatDayGroupHeader(localIsoDate: string): string {
  const today = getLocalDateISO();
  const yesterday = addDays(today, -1);
  if (localIsoDate === today) return `Hoy · ${formatShortDate(localIsoDate)}`;
  if (localIsoDate === yesterday) return `Ayer · ${formatShortDate(localIsoDate)}`;
  return formatShortDate(localIsoDate);
}

/**
 * Extracts local HH:mm (24h) from a UTC ISO timestamp for <input type="time">.
 */
export function getLocalTimeHHMM(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '12:00';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Combines a local calendar date (YYYY-MM-DD) and local time (HH:mm) into a UTC ISO timestamp string.
 */
export function combineLocalDateAndTimeToISO(
  localDate: string,
  localTimeHHMM: string,
): string | null {
  const dateParts = localDate.split('-').map(Number);
  if (dateParts.length !== 3 || dateParts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = dateParts;

  const timeParts = localTimeHHMM.split(':').map(Number);
  const hh = Number.isFinite(timeParts[0]) ? timeParts[0] : 12;
  const mm = Number.isFinite(timeParts[1]) ? timeParts[1] : 0;

  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}
