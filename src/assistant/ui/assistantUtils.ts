import type { AssistantBlock, AssistantCell, AssistantChartBlock, AssistantHeaderBlock } from '../domain/AssistantModels';

export const safeFileName = (title: string) =>
  (title || 'asistente').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) || 'asistente';

const PURE_NUMBER = /^-?\d+(\.\d+)?$/;
const LEADING_ZERO = /^-?0\d/;
const MAX_SAFE_DIGITS = 15;

/**
 * Convierte a número los strings numéricos puros (p. ej. "-120.00"), salvo que se
 * perdieran ceros iniciales o precisión (códigos "007", cifras de más de 15 dígitos).
 * El resto de strings se deja como texto; el Excel los marca como tipo texto
 * (ver exportTableToExcel), lo que evita la inyección de fórmulas sin mostrar un apóstrofo.
 */
export const sanitizeCell = (cell: AssistantCell): AssistantCell => {
  if (typeof cell !== 'string') return cell;
  if (PURE_NUMBER.test(cell) && !LEADING_ZERO.test(cell) && cell.replace(/\D/g, '').length <= MAX_SAFE_DIGITS) {
    const n = Number(cell);
    if (Number.isFinite(n)) return n;
  }
  return cell;
};

export const isValidChart = (b: AssistantChartBlock): boolean =>
  ['bar', 'line', 'pie'].includes(b.chart_type) &&
  typeof b.x_key === 'string' &&
  b.x_key.length > 0 &&
  Array.isArray(b.series) &&
  b.series.length > 0 &&
  b.series.every((s) => s && typeof s.key === 'string') &&
  Array.isArray(b.data) &&
  b.data.length > 0 &&
  b.data.every((d) => d && typeof d === 'object');

/** Filas con las series convertidas a número (recharts necesita números). */
export const chartRows = (b: AssistantChartBlock): Record<string, string | number>[] =>
  b.data.map((row) => {
    const out: Record<string, string | number> = { ...row };
    for (const s of b.series) {
      const n = Number(row[s.key]);
      out[s.key] = Number.isFinite(n) ? n : 0;
    }
    return out;
  });

/** Mensaje de error legible según el estado HTTP (coherente con la Fase 1). */
export function assistantErrorMessage(err: unknown, t: (key: string) => string): string {
  const status = (err as { name?: string; status?: number } | null)?.name === 'AssistantHttpError'
    ? (err as { status: number }).status
    : undefined;
  // 400: el backend envía un texto de validación legible (se muestra como texto plano).
  if (status === 400) {
    const backendError = (err as { backendError?: string }).backendError;
    if (backendError) return backendError;
  }
  if (status === 429) return t('assistant.rateLimited');
  if (status === 403) return t('assistant.forbidden');
  if (status === 404) return t('assistant.notFound');
  if (status !== undefined && status >= 500) return t('assistant.serverError');
  return t('assistant.error');
}

export function formatRelative(iso: string, locale: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return '';
  const diffSec = Math.round((time - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, secs] of units) {
    if (Math.abs(diffSec) >= secs) return rtf.format(Math.round(diffSec / secs), unit);
  }
  return rtf.format(0, 'second');
}

/** Nombre del día de la semana (lunes=0) en el idioma indicado. */
export function weekdayName(weekday: number, locale: string): string {
  // 1 de enero de 2024 fue lunes.
  return new Date(2024, 0, 1 + weekday).toLocaleDateString(locale, { weekday: 'long' });
}

export const formatHour = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

export const initialsOf = (first?: string, last?: string) =>
  `${(first ?? '').trim().charAt(0)}${(last ?? '').trim().charAt(0)}`.toUpperCase();

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** "YYYY-MM-DD" -> "dd/mm/yyyy" (cadena vacía si no es válida). */
export const formatIsoDate = (iso: string | null | undefined): string => {
  const m = typeof iso === 'string' ? ISO_DATE.exec(iso) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

/** "dd/mm/yyyy - dd/mm/yyyy" o cadena vacía si el bloque no tiene fechas. */
export const headerRangeText = (h: AssistantHeaderBlock | null | undefined): string => {
  if (!h) return '';
  const a = formatIsoDate(h.start_date);
  const b = formatIsoDate(h.end_date);
  if (a && b) return `${a} - ${b}`;
  return a || b;
};

export const findHeaderBlock = (blocks: AssistantBlock[]): AssistantHeaderBlock | null => {
  const h = blocks.find((b) => b && b.type === 'header') as AssistantHeaderBlock | undefined;
  return h && typeof h.title === 'string' ? h : null;
};
