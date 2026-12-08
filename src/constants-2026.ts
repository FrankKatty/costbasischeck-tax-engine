import Decimal from 'decimal.js';

import type { FilingStatus, LtcgThresholds, TaxBracket } from './types.ts';

/**
 * Authoritative 2026 Federal Tax Constants
 * Sources: Rev. Proc. 2025-32 & P.L. 119-21 (One Big Beautiful Bill Act)
 */

export const STANDARD_DEDUCTION_2026: Record<FilingStatus, Decimal> = {
  single: new Decimal('16100'),
  mfj: new Decimal('32200'),
  mfs: new Decimal('16100'),
  hoh: new Decimal('24150'),
};

export const ORDINARY_BRACKETS_2026: Record<
  FilingStatus,
  readonly TaxBracket[]
> = {
  single: [
    { lowerBound: new Decimal('0'), rate: new Decimal('0.10') },
    { lowerBound: new Decimal('12400'), rate: new Decimal('0.12') },
    { lowerBound: new Decimal('50400'), rate: new Decimal('0.22') },
    { lowerBound: new Decimal('105700'), rate: new Decimal('0.24') },
    { lowerBound: new Decimal('201775'), rate: new Decimal('0.32') },
    { lowerBound: new Decimal('256225'), rate: new Decimal('0.35') },
    { lowerBound: new Decimal('640600'), rate: new Decimal('0.37') },
  ],
  mfj: [
    { lowerBound: new Decimal('0'), rate: new Decimal('0.10') },
    { lowerBound: new Decimal('24800'), rate: new Decimal('0.12') },
    { lowerBound: new Decimal('100800'), rate: new Decimal('0.22') },
    { lowerBound: new Decimal('211400'), rate: new Decimal('0.24') },
    { lowerBound: new Decimal('403550'), rate: new Decimal('0.32') },
    { lowerBound: new Decimal('512450'), rate: new Decimal('0.35') },
    { lowerBound: new Decimal('768700'), rate: new Decimal('0.37') },
  ],
  mfs: [
    { lowerBound: new Decimal('0'), rate: new Decimal('0.10') },
    { lowerBound: new Decimal('12400'), rate: new Decimal('0.12') },
    { lowerBound: new Decimal('50400'), rate: new Decimal('0.22') },
    { lowerBound: new Decimal('105700'), rate: new Decimal('0.24') },
    { lowerBound: new Decimal('201775'), rate: new Decimal('0.32') },
    { lowerBound: new Decimal('256225'), rate: new Decimal('0.35') },
    { lowerBound: new Decimal('384350'), rate: new Decimal('0.37') },
  ],
  hoh: [
    { lowerBound: new Decimal('0'), rate: new Decimal('0.10') },
    { lowerBound: new Decimal('17700'), rate: new Decimal('0.12') },
    { lowerBound: new Decimal('67450'), rate: new Decimal('0.22') },
    { lowerBound: new Decimal('105700'), rate: new Decimal('0.24') },
    { lowerBound: new Decimal('201750'), rate: new Decimal('0.32') },
    { lowerBound: new Decimal('256200'), rate: new Decimal('0.35') },
    { lowerBound: new Decimal('640600'), rate: new Decimal('0.37') },
  ],
};

export const LTCG_THRESHOLDS_2026: Record<FilingStatus, LtcgThresholds> = {
  single: {
    zeroRateCap: new Decimal('49450'),
    fifteenRateCap: new Decimal('545500'),
  },
  mfj: {
    zeroRateCap: new Decimal('98900'),
    fifteenRateCap: new Decimal('613700'),
  },
  mfs: {
    zeroRateCap: new Decimal('49450'),
    fifteenRateCap: new Decimal('306850'),
  },
  hoh: {
    zeroRateCap: new Decimal('66200'),
    fifteenRateCap: new Decimal('579600'),
  },
};

export const LTCG_RATE_ZERO = new Decimal('0');
export const LTCG_RATE_FIFTEEN = new Decimal('0.15');
export const LTCG_RATE_TWENTY = new Decimal('0.20');

export const NIIT_RATE = new Decimal('0.038');

export const NIIT_MAGI_THRESHOLDS: Record<FilingStatus, Decimal> = {
  single: new Decimal('200000'),
  hoh: new Decimal('200000'),
  mfj: new Decimal('250000'),
  mfs: new Decimal('125000'),
};

export const CAPITAL_LOSS_DEDUCTION_LIMIT: Record<FilingStatus, Decimal> = {
  single: new Decimal('3000'),
  mfj: new Decimal('3000'),
  hoh: new Decimal('3000'),
  mfs: new Decimal('1500'),
};

/**
 * HHS 2025 Poverty Guidelines used for 2026 ACA 400% FPL Cliff:
 * Base (1 person): $15,650 + $5,500 * (householdSize - 1)
 * 400% FPL = guideline * 4 -> $62,600 for 1-person household.
 */
export const ACA_FPL_BASE_2025 = new Decimal('15650');
export const ACA_FPL_PER_ADDITIONAL_PERSON_2025 = new Decimal('5500');
export const ACA_CLIFF_MULTIPLIER = new Decimal('4');
