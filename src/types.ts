import type Decimal from 'decimal.js';

export type DecimalInput = Decimal.Value;

export type FilingStatus = 'single' | 'mfj' | 'mfs' | 'hoh';

export interface TaxBracket {
  readonly lowerBound: Decimal;
  readonly rate: Decimal;
}

export interface LtcgThresholds {
  readonly zeroRateCap: Decimal;
  readonly fifteenRateCap: Decimal;
}

export interface AcaCliffInput {
  enabled: boolean;
  /** Number of people in tax household (minimum 1). Defaults to 1. */
  householdSize?: number;
  /** Estimated annual Advance Premium Tax Credit (APTC) received in USD. */
  estimatedAnnualAptcUSD?: DecimalInput;
}

export interface TaxComparisonInput {
  filingStatus: FilingStatus;
  /** Non-crypto ordinary income (e.g., W-2 wages, 1099-NEC, etc.) in USD. */
  ordinaryIncomeUSD?: DecimalInput;
  /** Other non-crypto net investment income (e.g., taxable interest/ordinary dividends) in USD. */
  otherInvestmentIncomeUSD?: DecimalInput;
  /** Short-term disposal proceeds (held <= 1 year) in USD. */
  shortTermProceedsUSD?: DecimalInput;
  /** Short-term cost basis reported on Form 1099-DA (typically 0 if blank/$0). */
  shortTermReportedBasisUSD?: DecimalInput;
  /** Reconstructed actual short-term cost basis in USD. */
  shortTermTrueBasisUSD?: DecimalInput;
  /** Long-term disposal proceeds (held > 1 year) in USD. */
  longTermProceedsUSD?: DecimalInput;
  /** Long-term cost basis reported on Form 1099-DA (typically 0 if blank/$0). */
  longTermReportedBasisUSD?: DecimalInput;
  /** Reconstructed actual long-term cost basis in USD. */
  longTermTrueBasisUSD?: DecimalInput;
  /** Optional deduction override (e.g., itemized deductions); defaults to 2026 standard deduction. */
  customDeductionUSD?: DecimalInput;
  /** Optional 2026 uncapped ACA 400% FPL subsidy cliff check. */
  aca?: AcaCliffInput;
}

export interface TaxScenarioBreakdown {
  /** Adjusted Gross Income / Modified AGI in USD (2 decimal places). */
  magiUSD: string;
  /** Net Investment Income subject to NIIT consideration in USD. */
  netInvestmentIncomeUSD: string;
  /** Standard or custom deduction applied in USD. */
  deductionUSD: string;
  /** Total taxable income after deduction in USD. */
  totalTaxableIncomeUSD: string;
  /** Ordinary taxable income (excluding preferential LTCG) in USD. */
  ordinaryTaxableIncomeUSD: string;
  /** Taxable long-term capital gains stacked above ordinary taxable income in USD. */
  taxableLtcgUSD: string;
  /** Net short-term capital gain/loss before loss cap in USD. */
  netShortTermGainUSD: string;
  /** Net long-term capital gain/loss before loss cap in USD. */
  netLongTermGainUSD: string;
  /** Ordinary income tax (including STCG) in USD. */
  ordinaryIncomeTaxUSD: string;
  /** Long-term capital gains tax (0% / 15% / 20% stacked) in USD. */
  ltcgTaxUSD: string;
  /** Combined ordinary + LTCG federal tax in USD. */
  federalIncomeAndCapGainsTaxUSD: string;
  /** 3.8% Net Investment Income Tax in USD. */
  niitTaxUSD: string;
  /** Total federal tax (income + LTCG + NIIT) in USD. */
  totalFederalTaxUSD: string;
  /** Marginal ordinary income tax rate as decimal string (e.g., '0.22'). */
  marginalOrdinaryRate: string;
}

export interface AcaCliffResult {
  enabled: boolean;
  householdSize: number;
  /** 2026 400% FPL MAGI cliff threshold in USD. */
  cliffThresholdUSD: string;
  /** True if reconstructed MAGI <= cliff AND blank-basis MAGI > cliff. */
  cliffCrossed: boolean;
  /** True if even reconstructed MAGI already exceeds the 400% FPL cliff. */
  alreadyAboveCliff: boolean;
  /** Avoidable 100% uncapped ACA APTC repayment risk in USD (P.L. 119-21 § 71305). */
  avoidableClawbackUSD: string;
}

export interface TaxComparisonResult {
  taxYear: 2026;
  filingStatus: FilingStatus;
  /** Scenario A: Filing with broker blank/$0 reported basis. */
  blankBasis: TaxScenarioBreakdown;
  /** Scenario B: Filing with reconstructed actual cost basis. */
  reconstructedBasis: TaxScenarioBreakdown;
  /** Federal income + capital gains tax overpayment (Scenario A - Scenario B). */
  federalCapGainsTaxDiffUSD: string;
  /** Triggered NIIT overpayment (Scenario A - Scenario B). */
  niitDiffUSD: string;
  /** 2026 uncapped ACA 400% FPL subsidy clawback risk details. */
  acaCliff: AcaCliffResult;
  /** Total avoidable overpayment = federalCapGainsTaxDiff + niitDiff + acaCliff.avoidableClawback. */
  totalAvoidableOverpaymentUSD: string;
}

export type Form8949Box = 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'EXCEPTION_1';

export type Form8949Part =
  'PART_I_SHORT_TERM' | 'PART_II_LONG_TERM' | 'SCHEDULE_D_DIRECT';

export type Form8949Code = 'B' | 'T' | 'E' | 'M' | 'O';

export interface Form8949RouterInput {
  /** Did the taxpayer receive Form 1099-DA for this disposal? */
  received1099DA: boolean;
  /**
   * Actual holding period determined from taxpayer's acquisition records:
   * 'short_term' (<= 1 year) or 'long_term' (> 1 year).
   */
  actualHoldingPeriod: 'short_term' | 'long_term';
  /** Was cost basis reported to the IRS on Form 1099-DA (Box 2 checked)? */
  basisReportedToIRS?: boolean;
  /** Is the broker's reported basis accurate (no blank/$0, no Notice 2026-20 HIFO conflict)? */
  isBrokerBasisAccurate?: boolean;
  /** Is the broker's reported holding period accurate (e.g., no Box 12b transfer-in reset)? */
  isBrokerHoldingPeriodAccurate?: boolean;
  /** Did Form 1099-DA show top code 'Y' (holding period unknown)? */
  holdingPeriodUnknownOn1099DA?: boolean;
  /** Are there other special Form 1099-DA boxes/codes (1h, 1i, QOF) that disqualify Exception 1? */
  hasSpecial1099DACodes?: boolean;
  /** Reporting multiple rows as a single summary entry (requires Form 8453)? */
  isSummaryReporting?: boolean;
  /** Proceeds from Form 1099-DA Box 1f (or actual proceeds) in USD. */
  proceedsUSD?: DecimalInput;
  /** Cost basis reported by broker on Form 1099-DA Box 1g in USD (default '0'). */
  brokerReportedBasisUSD?: DecimalInput;
  /** Taxpayer's true reconstructed cost basis in USD (default '0'). */
  trueBasisUSD?: DecimalInput;
  /** Unreflected selling expenses/commissions in USD (triggers Code E). */
  sellingExpensesUSD?: DecimalInput;
  /** Other adjustment amount in USD (triggers Code O). */
  otherAdjustmentUSD?: DecimalInput;
}

export interface Form8949RouterResult {
  box: Form8949Box;
  part: Form8949Part;
  /** Adjustment codes to enter in Form 8949 Column (f), in standard order. */
  codes: Form8949Code[];
  /** Formatted string for Column (f), e.g. 'B', 'BT', or '' when blank. */
  columnFCodesString: string;
  /** Value to enter in Form 8949 Column (d) (Proceeds) in USD. */
  columnD_ProceedsUSD: string;
  /** Value to enter in Form 8949 Column (e) (Cost or other basis) in USD. */
  columnE_CostBasisUSD: string;
  /** Value to enter in Form 8949 Column (g) (Adjustment to gain or loss) in USD. */
  columnG_AdjustmentUSD: string;
  /** Resulting net gain or loss = Column (d) - Column (e) + Column (g) in USD. */
  netGainOrLossUSD: string;
  /** True if Exception 1 applies (may report directly on Schedule D Line 1a / 8a). */
  eligibleForException1: boolean;
  /** True if Code M summary reporting requires attaching Form 8453. */
  requiresForm8453: boolean;
  /** Explicit compliance/accuracy warnings (e.g., 1099-DA Box 1e/1f/1g vs 1099-B, no Box C/F). */
  warnings: string[];
  /** Step-by-step filing instructions for the taxpayer. */
  instructions: string[];
}
