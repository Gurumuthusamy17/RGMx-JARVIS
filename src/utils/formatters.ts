/**
 * Formats a numeric quantity strictly in Billions (B), Millions (M), or Thousands (K).
 */
export function formatCompactNumber(value: number, showPlus = false): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : showPlus && value > 0 ? '+' : '';

  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  }
  const inK = abs / 1_000;
  if (inK === 0) {
    return '0K';
  }
  if (inK >= 100) {
    return `${sign}${inK.toFixed(0)}K`;
  }
  if (inK >= 10) {
    return `${sign}${inK.toFixed(1)}K`;
  }
  return `${sign}${inK.toFixed(1)}K`;
}

/**
 * Formats an INR amount strictly in Billions (B), Millions (M), or Thousands (K) with ₹ prefix.
 */
export function formatCompactCurrency(
  rupees: number,
  showPlus = false
): string {
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? '-' : showPlus && rupees > 0 ? '+' : '';

  if (abs >= 1_000_000_000) {
    return `${sign}₹${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}₹${(abs / 1_000_000).toFixed(2)}M`;
  }
  const inK = abs / 1_000;
  if (inK === 0) {
    return '₹0K';
  }
  if (inK >= 100) {
    return `${sign}₹${inK.toFixed(0)}K`;
  }
  return `${sign}₹${inK.toFixed(1)}K`;
}

/**
 * Display-only formatter for signed percentage changes.
 * Returns "N/A" when base denominator is zero/null (never Infinity or NaN).
 */
export function formatSignedPct(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${value > 0 ? '+' : ''}${value.toFixed(decimals)}%`;
}

/**
 * Display-only formatter for absolute percentage change magnitude (without +/- sign).
 * Returns "N/A" when base denominator is zero/null.
 */
export function formatAbsPct(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${Math.abs(value).toFixed(decimals)}%`;
}

/**
 * Display-only formatter for percentage-point deltas.
 */
export function formatSignedPts(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${value > 0 ? '+' : ''}${value.toFixed(decimals)} pts`;
}

/**
 * Display-only formatter for percentage levels (e.g., GM%).
 */
export function formatPctLevel(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${value.toFixed(decimals)}%`;
}

