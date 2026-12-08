/**
 * @costbasischeck/tax-engine
 *
 * Pure TypeScript 2026 Federal Tax Overpayment & Cliff Engine (Module C)
 * and Form 8949 (2026) Box & Code Router (Module D).
 * All monetary & tax math uses decimal.js — zero native floating-point arithmetic.
 */

export const TAX_ENGINE_VERSION = '1.0.0';

export * from './types.ts';
export * from './constants-2026.ts';
export * from './decimal-utils.ts';
export * from './tax-calculator.ts';
export * from './form-8949-router.ts';
