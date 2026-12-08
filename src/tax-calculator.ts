import Decimal from 'decimal.js';

import {
  ACA_CLIFF_MULTIPLIER,
  ACA_FPL_BASE_2025,
  ACA_FPL_PER_ADDITIONAL_PERSON_2025,
  CAPITAL_LOSS_DEDUCTION_LIMIT,
  LTCG_RATE_FIFTEEN,
  LTCG_RATE_TWENTY,
  LTCG_THRESHOLDS_2026,
  NIIT_MAGI_THRESHOLDS,
  NIIT_RATE,
  ORDINARY_BRACKETS_2026,
  STANDARD_DEDUCTION_2026,
} from './constants-2026.ts';
import { clampZero, formatUsd, toDecimal, ZERO } from './decimal-utils.ts';
import type {
  AcaCliffInput,
  AcaCliffResult,
  DecimalInput,
  FilingStatus,
  TaxComparisonInput,
  TaxComparisonResult,
  TaxScenarioBreakdown,
} from './types.ts';

export interface OrdinaryTaxCalculation {
  tax: Decimal;
  marginalRate: Decimal;
}

/**
 * Calculate 2026 Federal Ordinary Income Tax using progressive brackets.
 * Applies to W-2/ordinary income and net short-term capital gains.
 */
export function calculateOrdinaryIncomeTax(
  filingStatus: FilingStatus,
  taxableOrdinaryIncome: DecimalInput
): OrdinaryTaxCalculation {
  const income = clampZero(toDecimal(taxableOrdinaryIncome));
  const brackets = ORDINARY_BRACKETS_2026[filingStatus];

  let totalTax = ZERO;
  let marginalRate = brackets[0].rate;

  for (let i = 0; i < brackets.length; i++) {
    const current = brackets[i];
    const next = brackets[i + 1];

    if (income.lte(current.lowerBound)) {
      break;
    }

    marginalRate = current.rate;

    const upperBound = next ? next.lowerBound : income;
    const taxableInBracket = clampZero(
      Decimal.min(income, upperBound).minus(current.lowerBound)
    );
    totalTax = totalTax.plus(taxableInBracket.mul(current.rate));
  }

  return {
    tax: totalTax,
    marginalRate,
  };
}

/**
 * Calculate 2026 Long-Term Capital Gains Tax by stacking taxable LTCG
 * on top of ordinary taxable income.
 */
export function calculateLtcgTax(
  filingStatus: FilingStatus,
  ordinaryTaxableIncome: DecimalInput,
  taxableLtcg: DecimalInput
): Decimal {
  const stackStart = clampZero(toDecimal(ordinaryTaxableIncome));
  const ltcg = clampZero(toDecimal(taxableLtcg));

  if (ltcg.isZero()) {
    return ZERO;
  }

  const stackEnd = stackStart.plus(ltcg);
  const { zeroRateCap, fifteenRateCap } = LTCG_THRESHOLDS_2026[filingStatus];

  // Portion falling between zeroRateCap and fifteenRateCap is taxed at 15%
  const fifteenLower = Decimal.max(stackStart, zeroRateCap);
  const fifteenUpper = Decimal.min(stackEnd, fifteenRateCap);
  const inFifteen = clampZero(fifteenUpper.minus(fifteenLower));

  // Portion above fifteenRateCap is taxed at 20%
  const twentyLower = Decimal.max(stackStart, fifteenRateCap);
  const inTwenty = clampZero(stackEnd.minus(twentyLower));

  return inFifteen.mul(LTCG_RATE_FIFTEEN).plus(inTwenty.mul(LTCG_RATE_TWENTY));
}

/**
 * Calculate 3.8% Net Investment Income Tax (NIIT).
 * Formula: 0.038 * min(netInvestmentIncome, max(0, MAGI - threshold))
 */
export function calculateNiit(
  filingStatus: FilingStatus,
  magi: DecimalInput,
  netInvestmentIncome: DecimalInput
): Decimal {
  const threshold = NIIT_MAGI_THRESHOLDS[filingStatus];
  const excessMagi = clampZero(toDecimal(magi).minus(threshold));
  const nii = clampZero(toDecimal(netInvestmentIncome));

  if (excessMagi.isZero() || nii.isZero()) {
    return ZERO;
  }

  const taxableNii = Decimal.min(nii, excessMagi);
  return taxableNii.mul(NIIT_RATE);
}

/**
 * Calculate the 2026 ACA 400% FPL MAGI cliff threshold for a given household size.
 * Single (1 person): $15,650 * 4 = $62,600.
 */
export function getAca400FplCliff2026(householdSize = 1): Decimal {
  const normalizedSize = Math.max(1, Math.floor(householdSize));
  const additionalPersons = new Decimal(normalizedSize - 1);
  const povertyGuideline = ACA_FPL_BASE_2025.plus(
    ACA_FPL_PER_ADDITIONAL_PERSON_2025.mul(additionalPersons)
  );
  return povertyGuideline.mul(ACA_CLIFF_MULTIPLIER);
}

/**
 * Evaluate the 2026 uncapped ACA 400% FPL subsidy cliff (P.L. 119-21 § 71305).
 */
export function evaluateAcaCliff(
  acaInput: AcaCliffInput | undefined,
  reconstructedMagi: DecimalInput,
  blankBasisMagi: DecimalInput
): AcaCliffResult {
  const householdSize = Math.max(1, Math.floor(acaInput?.householdSize ?? 1));
  const cliff = getAca400FplCliff2026(householdSize);

  const trueMagi = toDecimal(reconstructedMagi);
  const inflatedMagi = toDecimal(blankBasisMagi);

  const alreadyAboveCliff = trueMagi.gt(cliff);
  const cliffCrossed = trueMagi.lte(cliff) && inflatedMagi.gt(cliff);

  if (!acaInput?.enabled) {
    return {
      enabled: false,
      householdSize,
      cliffThresholdUSD: formatUsd(cliff),
      cliffCrossed: false,
      alreadyAboveCliff,
      avoidableClawbackUSD: formatUsd(ZERO),
    };
  }

  const aptc = clampZero(toDecimal(acaInput.estimatedAnnualAptcUSD));
  const avoidableClawback = cliffCrossed ? aptc : ZERO;

  return {
    enabled: true,
    householdSize,
    cliffThresholdUSD: formatUsd(cliff),
    cliffCrossed,
    alreadyAboveCliff,
    avoidableClawbackUSD: formatUsd(avoidableClawback),
  };
}

interface InternalScenarioResult {
  breakdown: TaxScenarioBreakdown;
  magi: Decimal;
  federalIncomeAndCapGainsTax: Decimal;
  niitTax: Decimal;
}

function computeScenario(params: {
  filingStatus: FilingStatus;
  ordinaryIncome: Decimal;
  otherInvestmentIncome: Decimal;
  stProceeds: Decimal;
  stBasis: Decimal;
  ltProceeds: Decimal;
  ltBasis: Decimal;
  deduction: Decimal;
}): InternalScenarioResult {
  const {
    filingStatus,
    ordinaryIncome,
    otherInvestmentIncome,
    stProceeds,
    stBasis,
    ltProceeds,
    ltBasis,
    deduction,
  } = params;

  const netSt = stProceeds.minus(stBasis);
  const netLt = ltProceeds.minus(ltBasis);
  const totalNetCapital = netSt.plus(netLt);

  let taxableNetStcg = ZERO;
  let taxableNetLtcg = ZERO;
  let capitalLossDeduction = ZERO;

  if (totalNetCapital.gte(ZERO)) {
    if (netSt.gte(ZERO) && netLt.gte(ZERO)) {
      taxableNetStcg = netSt;
      taxableNetLtcg = netLt;
    } else if (netSt.lt(ZERO)) {
      // Net STCL offsets LTCG
      taxableNetLtcg = totalNetCapital;
    } else {
      // Net LTCL offsets STCG
      taxableNetStcg = totalNetCapital;
    }
  } else {
    // Overall net capital loss offsets ordinary income up to $3,000 ($1,500 MFS)
    const lossCap = CAPITAL_LOSS_DEDUCTION_LIMIT[filingStatus];
    capitalLossDeduction = Decimal.min(totalNetCapital.abs(), lossCap);
  }

  const baseOrdinaryPlusStcg = ordinaryIncome
    .plus(otherInvestmentIncome)
    .plus(taxableNetStcg)
    .minus(capitalLossDeduction);

  const magi = clampZero(baseOrdinaryPlusStcg.plus(taxableNetLtcg));
  const nii = clampZero(
    otherInvestmentIncome.plus(
      totalNetCapital.gt(ZERO) ? totalNetCapital : ZERO
    )
  );

  const totalTaxableIncome = clampZero(magi.minus(deduction));
  const ordinaryTaxableIncome = clampZero(
    baseOrdinaryPlusStcg.minus(deduction)
  );
  // Unused standard deduction absorbs LTCG when ordinary taxable income is 0
  const taxableLtcg = clampZero(
    totalTaxableIncome.minus(ordinaryTaxableIncome)
  );

  const { tax: ordinaryIncomeTax, marginalRate } = calculateOrdinaryIncomeTax(
    filingStatus,
    ordinaryTaxableIncome
  );
  const ltcgTax = calculateLtcgTax(
    filingStatus,
    ordinaryTaxableIncome,
    taxableLtcg
  );
  const federalIncomeAndCapGainsTax = ordinaryIncomeTax.plus(ltcgTax);
  const niitTax = calculateNiit(filingStatus, magi, nii);
  const totalFederalTax = federalIncomeAndCapGainsTax.plus(niitTax);

  return {
    magi,
    federalIncomeAndCapGainsTax,
    niitTax,
    breakdown: {
      magiUSD: formatUsd(magi),
      netInvestmentIncomeUSD: formatUsd(nii),
      deductionUSD: formatUsd(deduction),
      totalTaxableIncomeUSD: formatUsd(totalTaxableIncome),
      ordinaryTaxableIncomeUSD: formatUsd(ordinaryTaxableIncome),
      taxableLtcgUSD: formatUsd(taxableLtcg),
      netShortTermGainUSD: formatUsd(netSt),
      netLongTermGainUSD: formatUsd(netLt),
      ordinaryIncomeTaxUSD: formatUsd(ordinaryIncomeTax),
      ltcgTaxUSD: formatUsd(ltcgTax),
      federalIncomeAndCapGainsTaxUSD: formatUsd(federalIncomeAndCapGainsTax),
      niitTaxUSD: formatUsd(niitTax),
      totalFederalTaxUSD: formatUsd(totalFederalTax),
      marginalOrdinaryRate: marginalRate.toFixed(2),
    },
  };
}

/**
 * Side-by-side 2026 federal tax comparison:
 * "Filing With Blank/$0 Basis" vs. "Filing With Reconstructed Basis".
 */
export function calculate2026TaxComparison(
  input: TaxComparisonInput
): TaxComparisonResult {
  const { filingStatus } = input;
  const ordinaryIncome = clampZero(toDecimal(input.ordinaryIncomeUSD));
  const otherInvestmentIncome = clampZero(
    toDecimal(input.otherInvestmentIncomeUSD)
  );

  const stProceeds = clampZero(toDecimal(input.shortTermProceedsUSD));
  const stReportedBasis = clampZero(toDecimal(input.shortTermReportedBasisUSD));
  const stTrueBasis = clampZero(toDecimal(input.shortTermTrueBasisUSD));

  const ltProceeds = clampZero(toDecimal(input.longTermProceedsUSD));
  const ltReportedBasis = clampZero(toDecimal(input.longTermReportedBasisUSD));
  const ltTrueBasis = clampZero(toDecimal(input.longTermTrueBasisUSD));

  const deduction =
    input.customDeductionUSD !== undefined && input.customDeductionUSD !== null
      ? clampZero(toDecimal(input.customDeductionUSD))
      : STANDARD_DEDUCTION_2026[filingStatus];

  const blankScenario = computeScenario({
    filingStatus,
    ordinaryIncome,
    otherInvestmentIncome,
    stProceeds,
    stBasis: stReportedBasis,
    ltProceeds,
    ltBasis: ltReportedBasis,
    deduction,
  });

  const reconstructedScenario = computeScenario({
    filingStatus,
    ordinaryIncome,
    otherInvestmentIncome,
    stProceeds,
    stBasis: stTrueBasis,
    ltProceeds,
    ltBasis: ltTrueBasis,
    deduction,
  });

  const federalCapGainsTaxDiff =
    blankScenario.federalIncomeAndCapGainsTax.minus(
      reconstructedScenario.federalIncomeAndCapGainsTax
    );
  const niitDiff = blankScenario.niitTax.minus(reconstructedScenario.niitTax);

  const acaCliff = evaluateAcaCliff(
    input.aca,
    reconstructedScenario.magi,
    blankScenario.magi
  );

  const totalAvoidableOverpayment = federalCapGainsTaxDiff
    .plus(niitDiff)
    .plus(toDecimal(acaCliff.avoidableClawbackUSD));

  return {
    taxYear: 2026,
    filingStatus,
    blankBasis: blankScenario.breakdown,
    reconstructedBasis: reconstructedScenario.breakdown,
    federalCapGainsTaxDiffUSD: formatUsd(federalCapGainsTaxDiff),
    niitDiffUSD: formatUsd(niitDiff),
    acaCliff,
    totalAvoidableOverpaymentUSD: formatUsd(totalAvoidableOverpayment),
  };
}
