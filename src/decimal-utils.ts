import Decimal from 'decimal.js';

import type { DecimalInput } from './types.ts';

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);

/**
 * Safely convert any Decimal.Value (string, number, Decimal) into a Decimal instance.
 * Defaults to 0 if undefined or null.
 */
export function toDecimal(value: DecimalInput | undefined | null): Decimal {
  if (value === undefined || value === null || value === '') {
    return ZERO;
  }
  return new Decimal(value);
}

/**
 * Clamp a Decimal value to be at least 0.
 */
export function clampZero(value: Decimal): Decimal {
  return Decimal.max(ZERO, value);
}

/**
 * Round a Decimal to 2 decimal places (standard USD cents, ROUND_HALF_UP) and return formatted string.
 */
export function formatUsd(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}
