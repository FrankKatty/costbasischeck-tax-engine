import { clampZero, formatUsd, toDecimal, ZERO } from './decimal-utils.ts';
import type {
  Form8949Box,
  Form8949Code,
  Form8949Part,
  Form8949RouterInput,
  Form8949RouterResult,
} from './types.ts';

/**
 * Route a 2026 digital asset disposal to the exact Form 8949 Box (G/H/I/J/K/L or Exception 1),
 * Column (f) adjustment codes (B/T/E/M/O), and Column (e)/(g) dollar amounts.
 */
export function routeForm8949(
  input: Form8949RouterInput
): Form8949RouterResult {
  const proceeds = clampZero(toDecimal(input.proceedsUSD));
  const brokerBasis = clampZero(toDecimal(input.brokerReportedBasisUSD));
  const trueBasis = clampZero(toDecimal(input.trueBasisUSD));
  const sellingExpenses = clampZero(toDecimal(input.sellingExpensesUSD));
  const otherAdjustment = toDecimal(input.otherAdjustmentUSD);

  const isShortTerm = input.actualHoldingPeriod === 'short_term';
  const actualPart: Form8949Part = isShortTerm
    ? 'PART_I_SHORT_TERM'
    : 'PART_II_LONG_TERM';

  const codes: Form8949Code[] = [];
  const warnings: string[] = [];
  const instructions: string[] = [];

  let box: Form8949Box;
  let part: Form8949Part = actualPart;
  let columnE = ZERO;
  let columnG = ZERO;
  let eligibleForException1 = false;
  let requiresForm8453 = false;

  if (!input.received1099DA) {
    // No Form 1099-DA received (DeFi, self-custody, foreign exchange, <= $10k stablecoins)
    box = isShortTerm ? 'I' : 'L';
    columnE = trueBasis;

    warnings.push(
      'Do NOT use Box C or Box F (those apply to Form 1099-B securities, not digital assets).'
    );
    instructions.push(
      `Report on Form 8949 ${isShortTerm ? 'Part I, Box I' : 'Part II, Box L'} (digital asset transaction not reported on Form 1099-DA).`,
      'Enter your actual reconstructed cost basis directly in Column (e).'
    );
  } else {
    warnings.push(
      'On 2026 Form 1099-DA: Box 1e = Date sold/disposed, Box 1f = Proceeds, Box 1g = Cost basis. Never confuse with Form 1099-B Box 1e or Box C/F.'
    );

    if (input.holdingPeriodUnknownOn1099DA) {
      instructions.push(
        'Form 1099-DA shows top Code Y (holding period unknown). Determine the original acquisition date from your own records and file in Part I (<= 1 year) or Part II (> 1 year).'
      );
    }

    if (!input.basisReportedToIRS) {
      // Box 9 noncovered / Box 1g blank -> Box H (Short-Term) or Box K (Long-Term)
      box = isShortTerm ? 'H' : 'K';
      columnE = trueBasis;

      instructions.push(
        `Report on Form 8949 ${isShortTerm ? 'Part I, Box H' : 'Part II, Box K'} (Form 1099-DA received, basis NOT reported to the IRS).`,
        'Enter your true reconstructed cost basis directly in Column (e). No Code B is needed.'
      );

      if (
        input.isBrokerHoldingPeriodAccurate === false &&
        !input.holdingPeriodUnknownOn1099DA
      ) {
        codes.push('T');
        instructions.push(
          `Add Code T in Column (f) because the broker reported the wrong holding period; file in ${isShortTerm ? 'Part I (Short-Term)' : 'Part II (Long-Term)'}.`
        );
      }
    } else {
      // Basis WAS reported to the IRS (Box 2 checked)
      const basisAccurate =
        input.isBrokerBasisAccurate !== false && brokerBasis.eq(trueBasis);
      const holdingPeriodAccurate =
        input.isBrokerHoldingPeriodAccurate !== false &&
        !input.holdingPeriodUnknownOn1099DA;
      const canUseException1 =
        basisAccurate &&
        holdingPeriodAccurate &&
        !input.hasSpecial1099DACodes &&
        !input.isSummaryReporting &&
        sellingExpenses.isZero() &&
        otherAdjustment.isZero();

      if (canUseException1) {
        box = 'EXCEPTION_1';
        part = 'SCHEDULE_D_DIRECT';
        eligibleForException1 = true;
        columnE = brokerBasis;

        instructions.push(
          `Eligible for Exception 1: You may skip Form 8949 and report directly on Schedule D ${isShortTerm ? 'Line 1a (Short-Term)' : 'Line 8a (Long-Term)'}.`
        );
      } else {
        // Box G (Short-Term) or Box J (Long-Term)
        box = isShortTerm ? 'G' : 'J';
        columnE = brokerBasis;

        instructions.push(
          `Report on Form 8949 ${isShortTerm ? 'Part I, Box G' : 'Part II, Box J'} (Form 1099-DA received, basis reported to the IRS).`,
          'Copy the broker-reported basis from Form 1099-DA Box 1g into Column (e).'
        );

        if (!basisAccurate) {
          codes.push('B');
          // Column (g) = brokerBasis - trueBasis (negative when trueBasis > brokerBasis)
          columnG = columnG.plus(brokerBasis.minus(trueBasis));
          instructions.push(
            'Enter Code B in Column (f) and enter (broker basis - true basis) in Column (g) to reconcile your actual cost basis.'
          );
        }

        if (!holdingPeriodAccurate && !input.holdingPeriodUnknownOn1099DA) {
          codes.push('T');
          instructions.push(
            `Enter Code T in Column (f) because the broker-reported holding period is incorrect; file in ${isShortTerm ? 'Part I (Short-Term)' : 'Part II (Long-Term)'}.`
          );
        }
      }
    }
  }

  // Additional modifiers applicable to Form 8949 rows (non-Exception 1)
  if (!eligibleForException1) {
    if (sellingExpenses.gt(ZERO)) {
      codes.push('E');
      columnG = columnG.minus(sellingExpenses);
      instructions.push(
        'Enter Code E in Column (f) and subtract unreflected selling expenses/commissions in Column (g).'
      );
    }

    if (!otherAdjustment.isZero()) {
      codes.push('O');
      columnG = columnG.plus(otherAdjustment);
      instructions.push(
        'Enter Code O in Column (f) for other required gain/loss adjustments in Column (g).'
      );
    }

    if (input.isSummaryReporting) {
      codes.push('M');
      requiresForm8453 = true;
      instructions.push(
        'Enter Code M in Column (f) for summary reporting of multiple transactions, and attach a supporting statement using Form 8453.'
      );
    }
  }

  const netGainOrLoss = proceeds.minus(columnE).plus(columnG);

  return {
    box,
    part,
    codes,
    columnFCodesString: codes.join(''),
    columnD_ProceedsUSD: formatUsd(proceeds),
    columnE_CostBasisUSD: formatUsd(columnE),
    columnG_AdjustmentUSD: formatUsd(columnG),
    netGainOrLossUSD: formatUsd(netGainOrLoss),
    eligibleForException1,
    requiresForm8453,
    warnings,
    instructions,
  };
}
