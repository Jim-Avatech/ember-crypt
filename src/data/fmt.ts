/** v1.61: show a number to two decimals at most, no trailing zeros (3, 3.05, 0.82). One decimal hid small per-rank gains (3.0 vs 3.05). */
export const fmtN = (v: number): string => String(Math.round(v * 100) / 100);
