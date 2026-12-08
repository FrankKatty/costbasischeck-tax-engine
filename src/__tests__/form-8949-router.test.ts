import { describe, expect, it } from 'vitest';

import { routeForm8949 } from '../index.ts';

describe('Form 8949 (2026) Box & Code Router', () => {
  it('routes non-1099-DA disposals to Box I (short-term) or Box L (long-term) with Box C/F warning', () => {
    const st = routeForm8949({
      received1099DA: false,
      actualHoldingPeriod: 'short_term',
      proceedsUSD: '12000',
      trueBasisUSD: '8000',
    });
    expect(st.box).toBe('I');
    expect(st.part).toBe('PART_I_SHORT_TERM');
    expect(st.codes).toEqual([]);
    expect(st.columnE_CostBasisUSD).toBe('8000.00');
    expect(st.columnG_AdjustmentUSD).toBe('0.00');
    expect(st.netGainOrLossUSD).toBe('4000.00');
    expect(st.warnings.some((w) => w.includes('Box C or Box F'))).toBe(true);

    const lt = routeForm8949({
      received1099DA: false,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '12000',
      trueBasisUSD: '8000',
    });
    expect(lt.box).toBe('L');
    expect(lt.part).toBe('PART_II_LONG_TERM');
  });

  it('routes 1099-DA with noncovered/blank basis (Box 2 unchecked) to Box H or Box K without Code B', () => {
    const st = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'short_term',
      proceedsUSD: '15000',
      brokerReportedBasisUSD: '0',
      trueBasisUSD: '11000',
    });
    expect(st.box).toBe('H');
    expect(st.part).toBe('PART_I_SHORT_TERM');
    expect(st.codes).toEqual([]);
    expect(st.columnFCodesString).toBe('');
    expect(st.columnE_CostBasisUSD).toBe('11000.00');
    expect(st.columnG_AdjustmentUSD).toBe('0.00');
    expect(st.netGainOrLossUSD).toBe('4000.00');

    const lt = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '15000',
      trueBasisUSD: '11000',
    });
    expect(lt.box).toBe('K');
    expect(lt.part).toBe('PART_II_LONG_TERM');
  });

  it('routes accurate Box 2 covered 1099-DA to Exception 1 (Schedule D direct)', () => {
    const res = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'long_term',
      isBrokerBasisAccurate: true,
      isBrokerHoldingPeriodAccurate: true,
      proceedsUSD: '10000',
      brokerReportedBasisUSD: '6000',
      trueBasisUSD: '6000',
    });

    expect(res.box).toBe('EXCEPTION_1');
    expect(res.part).toBe('SCHEDULE_D_DIRECT');
    expect(res.eligibleForException1).toBe(true);
    expect(res.codes).toEqual([]);
    expect(res.netGainOrLossUSD).toBe('4000.00');
  });

  it('routes Box 2 covered 1099-DA with literal $0 or HIFO mismatch to Box G/J + Code B negative adjustment', () => {
    // Literal $0 basis trap: Proceeds = $10,000, Broker Basis = $0, True Basis = $6,000
    // Column (e) = $0.00, Column (f) = 'B', Column (g) = 0 - 6000 = -6000.00, Gain = 4000.00
    const literalZero = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'short_term',
      isBrokerBasisAccurate: false,
      proceedsUSD: '10000',
      brokerReportedBasisUSD: '0',
      trueBasisUSD: '6000',
    });
    expect(literalZero.box).toBe('G');
    expect(literalZero.part).toBe('PART_I_SHORT_TERM');
    expect(literalZero.codes).toEqual(['B']);
    expect(literalZero.columnFCodesString).toBe('B');
    expect(literalZero.columnE_CostBasisUSD).toBe('0.00');
    expect(literalZero.columnG_AdjustmentUSD).toBe('-6000.00');
    expect(literalZero.netGainOrLossUSD).toBe('4000.00');

    // Notice 2026-20 HIFO vs FIFO reconciliation on Long-Term covered lot
    // Proceeds = $25,000, Broker FIFO Basis = $5,000, Taxpayer HIFO Basis = $18,000
    // Column (e) = 5000.00, Column (g) = 5000 - 18000 = -13000.00, Gain = 7000.00
    const hifoDiff = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'long_term',
      proceedsUSD: '25000',
      brokerReportedBasisUSD: '5000',
      trueBasisUSD: '18000',
    });
    expect(hifoDiff.box).toBe('J');
    expect(hifoDiff.part).toBe('PART_II_LONG_TERM');
    expect(hifoDiff.codes).toEqual(['B']);
    expect(hifoDiff.columnE_CostBasisUSD).toBe('5000.00');
    expect(hifoDiff.columnG_AdjustmentUSD).toBe('-13000.00');
    expect(hifoDiff.netGainOrLossUSD).toBe('7000.00');
  });

  it('appends Code T, Code E, Code M, and Code O modifiers and handles Code Y', () => {
    // Covered lot with wrong basis (B), wrong holding period (T), selling expenses (E),
    // other adjustment (O), and summary reporting (M)
    const combined = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: true,
      actualHoldingPeriod: 'long_term',
      isBrokerBasisAccurate: false,
      isBrokerHoldingPeriodAccurate: false,
      isSummaryReporting: true,
      proceedsUSD: '20000',
      brokerReportedBasisUSD: '0',
      trueBasisUSD: '12000',
      sellingExpensesUSD: '150',
      otherAdjustmentUSD: '-50',
    });

    expect(combined.box).toBe('J');
    expect(combined.part).toBe('PART_II_LONG_TERM');
    expect(combined.codes).toEqual(['B', 'T', 'E', 'O', 'M']);
    expect(combined.columnFCodesString).toBe('BTEOM');
    // Column (g) = (0 - 12000) - 150 + (-50) = -12200.00
    expect(combined.columnG_AdjustmentUSD).toBe('-12200.00');
    expect(combined.netGainOrLossUSD).toBe('7800.00');
    expect(combined.requiresForm8453).toBe(true);

    // Code Y (holding period unknown on 1099-DA) routes to Box H/K with instruction
    const codeY = routeForm8949({
      received1099DA: true,
      basisReportedToIRS: false,
      actualHoldingPeriod: 'long_term',
      holdingPeriodUnknownOn1099DA: true,
      proceedsUSD: '5000',
      trueBasisUSD: '2000',
    });
    expect(codeY.box).toBe('K');
    expect(codeY.instructions.some((i) => i.includes('Code Y'))).toBe(true);
  });
});
