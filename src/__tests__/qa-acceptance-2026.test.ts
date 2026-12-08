import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';

import {
  calculate2026TaxComparison,
  calculateLtcgTax,
  calculateNiit,
  calculateOrdinaryIncomeTax,
  evaluateAcaCliff,
  getAca400FplCliff2026,
  routeForm8949,
} from '../index.ts';

/**
 * QA acceptance suite (pre-launch audit).
 * Independent expected values: Rev. Proc. 2025-32 brackets, statutory NIIT
 * thresholds, P.L. 119-21 ACA 400% FPL cliff, IRS Form 8949 instructions.
 */

describe('QA-1 · Decimal precision & cent-level boundaries', () => {
  it('0.1 + 0.2 stays exactly 0.30 through the tax engine (no IEEE-754 drift)', () => {
    const res = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '0.1',
      shortTermProceedsUSD: '0.2',
      shortTermReportedBasisUSD: '0',
      shortTermTrueBasisUSD: '0',
    });
    expect(res.blankBasis.magiUSD).toBe('0.30');
    // Naive float math would give 0.30000000000000004
    expect(new Decimal('0.1').plus('0.2').toFixed()).toBe('0.3');
  });

  it('preserves 18-decimal crypto quantities and produces zero tax at sub-cent scale', () => {
    const res = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '0',
      longTermProceedsUSD: '0.000000000000000001',
      longTermReportedBasisUSD: '0',
      longTermTrueBasisUSD: '0',
    });
    // Gain is 1e-18 USD: below the standard deduction, so no taxable income.
    expect(res.blankBasis.totalTaxableIncomeUSD).toBe('0.00');
    expect(res.blankBasis.totalFederalTaxUSD).toBe('0.00');
    expect(res.blankBasis.magiUSD).toBe('0.00');
  });

  it('keeps $0.01 of extra proceeds as exactly one cent of taxable income', () => {
    const res = calculate2026TaxComparison({
      filingStatus: 'single',
      // 16,100 standard deduction + 0.01 -> taxable ordinary = 0.01
      ordinaryIncomeUSD: '16100.01',
      shortTermProceedsUSD: '0',
    });
    expect(res.blankBasis.ordinaryTaxableIncomeUSD).toBe('0.01');
    expect(res.blankBasis.ordinaryIncomeTaxUSD).toBe('0.00'); // 0.01 * 10% = 0.001 -> 0.00
    expect(res.blankBasis.marginalOrdinaryRate).toBe('0.10');
  });

  it('accumulates 10,000 cent-scale rows with zero drift', () => {
    // 10,000 disposals of $0.01 proceeds each = $100.00 exactly
    let proceeds = new Decimal(0);
    for (let i = 0; i < 10000; i++) {
      proceeds = proceeds.plus('0.01');
    }
    expect(proceeds.toFixed(2)).toBe('100.00');
  });

  it('survives blank, null and undefined numeric inputs without NaN/Infinity', () => {
    const res = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '',
      shortTermProceedsUSD: undefined,
      longTermProceedsUSD: null as unknown as string,
    });
    const fields = Object.values(res.blankBasis);
    for (const f of fields) {
      expect(String(f)).not.toContain('NaN');
      expect(String(f)).not.toContain('Infinity');
    }
    expect(res.blankBasis.totalFederalTaxUSD).toBe('0.00');
  });
});

describe('QA-2 · Bracket boundary ±$1 for all four filing statuses', () => {
  const cases: Array<{
    status: 'single' | 'mfj' | 'mfs' | 'hoh';
    boundary: string;
    taxAtBoundary: string;
    topRate: string;
  }> = [
    {
      status: 'single',
      boundary: '12400',
      taxAtBoundary: '1240.00',
      topRate: '0.12',
    },
    {
      status: 'single',
      boundary: '50400',
      taxAtBoundary: '5800.00',
      topRate: '0.22',
    },
    {
      status: 'single',
      boundary: '105700',
      taxAtBoundary: '17966.00',
      topRate: '0.24',
    },
    {
      status: 'single',
      boundary: '201775',
      taxAtBoundary: '41024.00',
      topRate: '0.32',
    },
    {
      status: 'single',
      boundary: '256225',
      taxAtBoundary: '58448.00',
      topRate: '0.35',
    },
    {
      status: 'single',
      boundary: '640600',
      taxAtBoundary: '192979.25',
      topRate: '0.37',
    },
    {
      status: 'mfj',
      boundary: '24800',
      taxAtBoundary: '2480.00',
      topRate: '0.12',
    },
    {
      status: 'mfj',
      boundary: '100800',
      taxAtBoundary: '11600.00',
      topRate: '0.22',
    },
    {
      status: 'mfj',
      boundary: '211400',
      taxAtBoundary: '35932.00',
      topRate: '0.24',
    },
    {
      status: 'mfj',
      boundary: '403550',
      taxAtBoundary: '82048.00',
      topRate: '0.32',
    },
    {
      status: 'mfj',
      boundary: '512450',
      taxAtBoundary: '116896.00',
      topRate: '0.35',
    },
    {
      status: 'mfj',
      boundary: '768700',
      taxAtBoundary: '206583.50',
      topRate: '0.37',
    },
    {
      status: 'mfs',
      boundary: '12400',
      taxAtBoundary: '1240.00',
      topRate: '0.12',
    },
    {
      status: 'mfs',
      boundary: '50400',
      taxAtBoundary: '5800.00',
      topRate: '0.22',
    },
    {
      status: 'mfs',
      boundary: '105700',
      taxAtBoundary: '17966.00',
      topRate: '0.24',
    },
    {
      status: 'mfs',
      boundary: '201775',
      taxAtBoundary: '41024.00',
      topRate: '0.32',
    },
    {
      status: 'mfs',
      boundary: '256225',
      taxAtBoundary: '58448.00',
      topRate: '0.35',
    },
    {
      status: 'mfs',
      boundary: '384350',
      taxAtBoundary: '103291.75',
      topRate: '0.37',
    },
    {
      status: 'hoh',
      boundary: '17700',
      taxAtBoundary: '1770.00',
      topRate: '0.12',
    },
    {
      status: 'hoh',
      boundary: '67450',
      taxAtBoundary: '7740.00',
      topRate: '0.22',
    },
    {
      status: 'hoh',
      boundary: '105700',
      taxAtBoundary: '16155.00',
      topRate: '0.24',
    },
    {
      status: 'hoh',
      boundary: '201750',
      taxAtBoundary: '39207.00',
      topRate: '0.32',
    },
    {
      status: 'hoh',
      boundary: '256200',
      taxAtBoundary: '56631.00',
      topRate: '0.35',
    },
    {
      status: 'hoh',
      boundary: '640600',
      taxAtBoundary: '191171.00',
      topRate: '0.37',
    },
  ];

  for (const c of cases) {
    it(`${c.status} at exactly $${c.boundary} stays in the lower bracket`, () => {
      const at = calculateOrdinaryIncomeTax(c.status, c.boundary);
      expect(at.tax.toFixed(2)).toBe(c.taxAtBoundary);
      expect(at.marginalRate.toFixed(2)).not.toBe(c.topRate);
    });

    it(`${c.status} at $${c.boundary} + $1 crosses into ${c.topRate}`, () => {
      const next = new Decimal(c.boundary).plus('1');
      const over = calculateOrdinaryIncomeTax(c.status, next);
      expect(over.marginalRate.toFixed(2)).toBe(c.topRate);
      expect(over.tax.minus(c.taxAtBoundary).toFixed(2)).toBe(
        new Decimal(c.topRate).toFixed(2)
      );
    });
  }

  it('never applies a bracket to income below its lower bound (no double counting)', () => {
    for (const status of ['single', 'mfj', 'mfs', 'hoh'] as const) {
      const tax = calculateOrdinaryIncomeTax(status, '3000').tax;
      expect(tax.toFixed(2)).toBe('300.00');
    }
  });

  it('clamps negative ordinary income to zero tax', () => {
    expect(calculateOrdinaryIncomeTax('single', '-99999').tax.toFixed(2)).toBe(
      '0.00'
    );
  });
});

describe('QA-3 · LTCG 0/15/20 stacking boundaries', () => {
  it('single: $49,450 of LTCG on zero ordinary income is fully 0%', () => {
    expect(calculateLtcgTax('single', '0', '49450').toFixed(2)).toBe('0.00');
    expect(calculateLtcgTax('single', '0', '49451').toFixed(2)).toBe('0.15');
  });

  it('single: stack starts at ordinary taxable income, not at zero', () => {
    // ordinary 40,000 -> only 9,450 of LTCG fits in the 0% band
    expect(calculateLtcgTax('single', '40000', '9450').toFixed(2)).toBe('0.00');
    expect(calculateLtcgTax('single', '40000', '9451').toFixed(2)).toBe('0.15');
  });

  it('single: 15% -> 20% boundary at $545,500 inclusive', () => {
    const base = calculateLtcgTax('single', '49450', '496050'); // stackEnd = 545,500
    expect(base.toFixed(2)).toBe('74407.50');
    const oneMore = calculateLtcgTax('single', '49450', '496051');
    expect(oneMore.minus(base).toFixed(2)).toBe('0.20');
  });

  it('mfj / mfs / hoh honour their own 0% and 15% caps', () => {
    expect(calculateLtcgTax('mfj', '0', '98900').toFixed(2)).toBe('0.00');
    expect(calculateLtcgTax('mfj', '0', '98901').toFixed(2)).toBe('0.15');
    expect(calculateLtcgTax('mfs', '0', '49450').toFixed(2)).toBe('0.00');
    expect(calculateLtcgTax('mfs', '0', '49451').toFixed(2)).toBe('0.15');
    expect(calculateLtcgTax('hoh', '0', '66200').toFixed(2)).toBe('0.00');
    expect(calculateLtcgTax('hoh', '0', '66201').toFixed(2)).toBe('0.15');
  });

  it('returns zero for zero or negative LTCG', () => {
    expect(calculateLtcgTax('single', '100000', '0').toFixed(2)).toBe('0.00');
    expect(calculateLtcgTax('single', '100000', '-5000').toFixed(2)).toBe(
      '0.00'
    );
  });
});

describe('QA-4 · 3.8% NIIT thresholds ±$0.01', () => {
  it('is exactly zero at each statutory threshold', () => {
    expect(calculateNiit('single', '200000', '100000').toFixed(2)).toBe('0.00');
    expect(calculateNiit('mfj', '250000', '100000').toFixed(2)).toBe('0.00');
    expect(calculateNiit('mfs', '125000', '100000').toFixed(2)).toBe('0.00');
    expect(calculateNiit('hoh', '200000', '100000').toFixed(2)).toBe('0.00');
  });

  it('charges 3.8% on the first cent above each threshold', () => {
    expect(calculateNiit('single', '200000.01', '100000').toFixed(5)).toBe(
      '0.00038'
    );
    expect(calculateNiit('mfj', '250000.01', '100000').toFixed(5)).toBe(
      '0.00038'
    );
    expect(calculateNiit('mfs', '125000.01', '100000').toFixed(5)).toBe(
      '0.00038'
    );
    expect(calculateNiit('hoh', '200000.01', '100000').toFixed(5)).toBe(
      '0.00038'
    );
  });

  it('below threshold with negative/zero NII yields zero', () => {
    expect(calculateNiit('single', '199999.99', '100000').toFixed(2)).toBe(
      '0.00'
    );
    expect(calculateNiit('single', '500000', '0').toFixed(2)).toBe('0.00');
    expect(calculateNiit('single', '500000', '-1000').toFixed(2)).toBe('0.00');
  });

  it('caps at min(NII, excess MAGI)', () => {
    // excess MAGI = 1,000 but NII = 100,000 -> 1,000 * 3.8% = 38.00
    expect(calculateNiit('single', '201000', '100000').toFixed(2)).toBe(
      '38.00'
    );
  });
});

describe('QA-5 · ACA 400% FPL cliff（2026, P.L. 119-21 § 71305）', () => {
  it('computes household thresholds (1..8)', () => {
    const expected: Record<number, string> = {
      1: '62600.00',
      2: '84600.00',
      3: '106600.00',
      4: '128600.00',
      5: '150600.00',
      6: '172600.00',
      7: '194600.00',
      8: '216600.00',
    };
    for (const [size, value] of Object.entries(expected)) {
      expect(getAca400FplCliff2026(Number(size)).toFixed(2)).toBe(value);
    }
  });

  it('treats household size 0 / negative / fractional defensively', () => {
    expect(getAca400FplCliff2026(0).toFixed(2)).toBe('62600.00');
    expect(getAca400FplCliff2026(-3).toFixed(2)).toBe('62600.00');
    expect(getAca400FplCliff2026(2.9).toFixed(2)).toBe('84600.00');
  });

  it('single filer: $62,600 is safe, $62,600.01 triggers full clawback', () => {
    const safe = evaluateAcaCliff(
      { enabled: true, householdSize: 1, estimatedAnnualAptcUSD: '7200' },
      '62600',
      '62600'
    );
    expect(safe.cliffCrossed).toBe(false);
    expect(safe.avoidableClawbackUSD).toBe('0.00');

    const crossed = evaluateAcaCliff(
      { enabled: true, householdSize: 1, estimatedAnnualAptcUSD: '7200' },
      '62600',
      '62600.01'
    );
    expect(crossed.cliffCrossed).toBe(true);
    expect(crossed.avoidableClawbackUSD).toBe('7200.00');
  });

  it('multi-person household: crossing at exactly threshold + $1', () => {
    const res = evaluateAcaCliff(
      { enabled: true, householdSize: 4, estimatedAnnualAptcUSD: '18400' },
      '128600',
      '128601'
    );
    expect(res.cliffThresholdUSD).toBe('128600.00');
    expect(res.cliffCrossed).toBe(true);
    expect(res.avoidableClawbackUSD).toBe('18400.00');
  });

  it('does not warn when reconstructed MAGI is already above the cliff', () => {
    const res = evaluateAcaCliff(
      { enabled: true, householdSize: 2, estimatedAnnualAptcUSD: '9000' },
      '90000',
      '95000'
    );
    expect(res.alreadyAboveCliff).toBe(true);
    expect(res.cliffCrossed).toBe(false);
    expect(res.avoidableClawbackUSD).toBe('0.00');
  });

  it('disabled ACA returns enabled:false and never claims a clawback', () => {
    const res = evaluateAcaCliff(undefined, '10000', '999999');
    expect(res.enabled).toBe(false);
    expect(res.cliffCrossed).toBe(false);
    expect(res.avoidableClawbackUSD).toBe('0.00');
  });

  it('negative APTC input never produces a negative clawback', () => {
    const res = evaluateAcaCliff(
      { enabled: true, householdSize: 1, estimatedAnnualAptcUSD: '-5000' },
      '60000',
      '70000'
    );
    expect(res.avoidableClawbackUSD).toBe('0.00');
  });
});

describe('QA-6 · Capital loss cap and scenario arithmetic identity', () => {
  it('caps net capital loss at $3,000 (single) / $1,500 (MFS)', () => {
    for (const [status, cap] of [
      ['single', '3000'],
      ['mfj', '3000'],
      ['hoh', '3000'],
      ['mfs', '1500'],
    ] as const) {
      const res = calculate2026TaxComparison({
        filingStatus: status,
        ordinaryIncomeUSD: '100000',
        shortTermProceedsUSD: '1000',
        shortTermReportedBasisUSD: '0',
        shortTermTrueBasisUSD: '50000',
      });
      expect(res.reconstructedBasis.magiUSD).toBe(
        new Decimal('100000').minus(cap).toFixed(2)
      );
    }
  });

  it('total overpayment equals the sum of its three components (no rounding gap)', () => {
    const res = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '210000',
      longTermProceedsUSD: '60000',
      longTermReportedBasisUSD: '0',
      longTermTrueBasisUSD: '20000',
      aca: { enabled: true, householdSize: 1, estimatedAnnualAptcUSD: '5100' },
    });
    const sum = new Decimal(res.federalCapGainsTaxDiffUSD)
      .plus(res.niitDiffUSD)
      .plus(res.acaCliff.avoidableClawbackUSD);
    expect(sum.toFixed(2)).toBe(res.totalAvoidableOverpaymentUSD);
  });

  it('blank-basis filing never yields a smaller tax bill than reconstructed basis', () => {
    for (const status of ['single', 'mfj', 'mfs', 'hoh'] as const) {
      for (let proceeds = 1000; proceeds <= 400000; proceeds += 37000) {
        const res = calculate2026TaxComparison({
          filingStatus: status,
          ordinaryIncomeUSD: '90000',
          shortTermProceedsUSD: String(proceeds),
          shortTermReportedBasisUSD: '0',
          shortTermTrueBasisUSD: String(Math.round(proceeds * 0.6)),
        });
        expect(new Decimal(res.totalAvoidableOverpaymentUSD).gte(0)).toBe(true);
      }
    }
  });
});

describe('QA-7 · Form 8949 router — full path matrix', () => {
  it('Matrix 1: no 1099-DA -> Box I (ST) / Box L (LT)', () => {
    const st = routeForm8949({
      received1099DA: false,
      actualHoldingPeriod: 'short_term',
      proceedsUSD: '1000',
      trueBasisUSD: '400',
    });
    expect([st.box, st.part, st.codes.join('')]).toEqual([
      'I',
      'PART_I_SHORT_TERM',
      '',
    ]);

    const lt = routeForm8949({
      received1099DA: false,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '1000',
      trueBasisUSD: '400',
    });
    expect([lt.box, lt.part, lt.columnE_CostBasisUSD]).toEqual([
      'L',
      'PART_II_LONG_TERM',
      '400.00',
    ]);
  });

  it('Matrix 2: 1099-DA with Box 9 noncovered -> Box H / Box K, no Code B', () => {
    const st = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'short_term',
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '0',
      trueBasisUSD: '400',
    });
    expect([st.box, st.codes.join(''), st.columnG_AdjustmentUSD]).toEqual([
      'H',
      '',
      '0.00',
    ]);

    const lt = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '1000',
      trueBasisUSD: '400',
    });
    expect([lt.box, lt.codes.join('')]).toEqual(['K', '']);
  });

  it('Matrix 3: covered + accurate + clean -> Exception 1 (Schedule D direct)', () => {
    for (const term of ['short_term', 'long_term'] as const) {
      const res = routeForm8949({
        received1099DA: true,
        basisReportedToIRS: true,
        actualHoldingPeriod: term,
        isBrokerBasisAccurate: true,
        isBrokerHoldingPeriodAccurate: true,
        proceedsUSD: '1000',
        brokerReportedBasisUSD: '400',
        trueBasisUSD: '400',
      });
      expect(res.box).toBe('EXCEPTION_1');
      expect(res.part).toBe('SCHEDULE_D_DIRECT');
      expect(res.eligibleForException1).toBe(true);
      expect(res.codes).toEqual([]);
    }
  });

  it('Matrix 4: literal $0 / HIFO conflict -> Box G/J + Code B with negative Column (g)', () => {
    const literalZero = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'short_term',
      isBrokerBasisAccurate: false,
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '0',
      trueBasisUSD: '400',
    });
    expect(literalZero.box).toBe('G');
    expect(literalZero.codes).toEqual(['B']);
    expect(literalZero.columnE_CostBasisUSD).toBe('0.00');
    expect(literalZero.columnG_AdjustmentUSD).toBe('-400.00');
    expect(literalZero.netGainOrLossUSD).toBe('600.00');

    const hifo = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '400',
      trueBasisUSD: '700',
    });
    expect(hifo.box).toBe('J');
    expect(hifo.columnG_AdjustmentUSD).toBe('-300.00');
    expect(hifo.netGainOrLossUSD).toBe('300.00');
  });

  it('Matrix 5: wrong holding period only -> Code T', () => {
    const res = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'long_term',
      isBrokerHoldingPeriodAccurate: false,
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '400',
      trueBasisUSD: '400',
    });
    expect(res.box).toBe('J');
    expect(res.codes).toEqual(['T']);
  });

  it('Matrix 6: unknown holding period (Code Y) keeps basis path and warns', () => {
    const res = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'long_term',
      holdingPeriodUnknownOn1099DA: true,
      proceedsUSD: '1000',
      trueBasisUSD: '400',
    });
    expect(res.box).toBe('K');
    expect(res.codes).toEqual([]);
    expect(res.instructions.some((i) => i.includes('Code Y'))).toBe(true);
  });

  it('Matrix 7: summary reporting -> Code M + Form 8453 requirement', () => {
    const res = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '400',
      trueBasisUSD: '400',
      isSummaryReporting: true,
    });
    expect(res.box).toBe('J');
    expect(res.codes).toEqual(['M']);
    expect(res.requiresForm8453).toBe(true);
  });

  it('Matrix 8: selling expenses -> Code E negative adjustment', () => {
    const res = routeForm8949({
      received1099DA: false,
      actualHoldingPeriod: 'short_term',
      proceedsUSD: '1000',
      trueBasisUSD: '400',
      sellingExpensesUSD: '25',
    });
    expect(res.box).toBe('I');
    expect(res.codes).toEqual(['E']);
    expect(res.columnG_AdjustmentUSD).toBe('-25.00');
    expect(res.netGainOrLossUSD).toBe('575.00');
  });

  it('Matrix 9: other adjustment -> Code O additive adjustment', () => {
    const res = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'short_term',
      proceedsUSD: '1000',
      trueBasisUSD: '400',
      otherAdjustmentUSD: '60',
    });
    expect(res.codes).toEqual(['O']);
    expect(res.columnG_AdjustmentUSD).toBe('60.00');
    expect(res.netGainOrLossUSD).toBe('660.00');
  });

  it('Matrix 10: full stack keeps canonical code order B,T,E,O,M', () => {
    const res = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'long_term',
      isBrokerBasisAccurate: false,
      isBrokerHoldingPeriodAccurate: false,
      isSummaryReporting: true,
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '100',
      trueBasisUSD: '400',
      sellingExpensesUSD: '10',
      otherAdjustmentUSD: '-5',
    });
    expect(res.columnFCodesString).toBe('BTEOM');
    expect(res.columnG_AdjustmentUSD).toBe('-315.00');
    expect(res.netGainOrLossUSD).toBe('585.00');
  });

  it('disqualifies Exception 1 when special 1099-DA codes / expenses / adjustments exist', () => {
    const special = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'short_term',
      isBrokerBasisAccurate: true,
      isBrokerHoldingPeriodAccurate: true,
      hasSpecial1099DACodes: true,
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '400',
      trueBasisUSD: '400',
    });
    expect(special.box).toBe('G');
    expect(special.eligibleForException1).toBe(false);

    const withExpense = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'short_term',
      isBrokerBasisAccurate: true,
      isBrokerHoldingPeriodAccurate: true,
      proceedsUSD: '1000',
      brokerReportedBasisUSD: '400',
      trueBasisUSD: '400',
      sellingExpensesUSD: '5',
    });
    expect(withExpense.box).toBe('G');
    expect(withExpense.codes).toEqual(['E']);
  });

  it('always warns against Form 1099-B Box C/F for digital assets', () => {
    const res = routeForm8949({
      received1099DA: false,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '10',
      trueBasisUSD: '5',
    });
    expect(res.warnings.some((w) => w.includes('Box C or Box F'))).toBe(true);
  });

  it('clamps negative proceeds/basis inputs to zero and never emits negative Column (d)/(e)', () => {
    const res = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'short_term',
      proceedsUSD: '-500',
      trueBasisUSD: '-300',
    });
    expect(res.columnD_ProceedsUSD).toBe('0.00');
    expect(res.columnE_CostBasisUSD).toBe('0.00');
    expect(res.netGainOrLossUSD).toBe('0.00');
  });
});
