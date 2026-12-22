// Official Mécascope Prestige inauguration, in Europe/Paris (CET in January).
export const OPENING_ISO = '2027-01-06T18:00:00+01:00';
export const opening = Date.parse(OPENING_ISO);
export const OPENING_LABEL = '6 janvier 2027 à 18 h';
export const OPENING_SHORT = '6 janvier à 18 h';
export const OPENING_NAV = '06/01 · 18 h';
export function countdown(now = Date.now()) {
  const total = Math.max(0, Math.ceil((opening - now) / 1000));
  return [Math.floor(total / 86400), Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60];
}
export const isBeforeOpening = (now = Date.now()) => now < opening;
