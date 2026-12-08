import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';

import {
  calculate2026TaxComparison,
  calculateLtcgTax,
  calculateNiit,
  calculateOrdinaryIncomeTax,
  evaluateAcaCliff,
  getAca400FplCliff2026,
} from '../index.ts';

describe('2026 Federal Ordinary Income Tax & Cross-Bracket Jumping', () => {
  it('computes exact single-filer tax across 10%, 12%, 22%, and 24% brackets', () => {
    // Taxable ordinary income = $120,000 (Single)
    // 10%: 12,400 * 0.10 = 1,240.00
    // 12%: (50,400 - 12,400) * 0.12 = 38,000 * 0.12 = 4,560.00
    // 22%: (105,700 - 50,400) * 0.22 = 55,300 * 0.22 = 12,166.00
    // 24%: (120,000 - 105,700) * 0.24 = 14,300 * 0.24 = 3,432.00
    // Total = 21,398.00
    const res = calculateOrdinaryIncomeTax('single', '120000');
    expect(res.tax.toFixed(2)).toBe('21398.00');
    expect(res.marginalRate.toFixed(2)).toBe('0.24');
  });

  it('handles cross-bracket jumping when blank-basis STCG pushes across 12% -> 22% -> 24%', () => {
    // Single filer: $60,000 W-2 -> $43,900 taxable ordinary income (12% bracket)
    // Adding $70,000 blank-basis ST proceeds jumps across $50,400 (22%) and $105,700 (24%)
    const result = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '60000',
      shortTermProceedsUSD: '70000',
      shortTermReportedBasisUSD: '0',
      shortTermTrueBasisUSD: '65000', // true gain = $5,000 (stays in 12% bracket: $48,900 <= $50,400)
    });

    expect(result.reconstructedBasis.ordinaryTaxableIncomeUSD).toBe('48900.00');
    expect(result.reconstructedBasis.marginalOrdinaryRate).toBe('0.12');

    expect(result.blankBasis.ordinaryTaxableIncomeUSD).toBe('113900.00');
    expect(result.blankBasis.marginalOrdinaryRate).toBe('0.24');

    // Reconstructed tax: 12,400*0.10 + (48,900-12,400)*0.12 = 1,240 + 4,380 = 5,620.00
    expect(result.reconstructedBasis.ordinaryIncomeTaxUSD).toBe('5620.00');
    // Blank tax: 1,240 + 4,560 + 12,166 + (113,900-105,700)*0.24 = 17,966 + 1,968 = 19,934.00
    expect(result.blankBasis.ordinaryIncomeTaxUSD).toBe('19934.00');
    expect(result.federalCapGainsTaxDiffUSD).toBe('14314.00');
  });

  it('supports all filing statuses (mfj, mfs, hoh) and zero/negative income clamping', () => {
    expect(calculateOrdinaryIncomeTax('mfj', '0').tax.toFixed(2)).toBe('0.00');
    expect(calculateOrdinaryIncomeTax('mfs', '-500').tax.toFixed(2)).toBe(
      '0.00'
    );

    // HoH: $70,000 taxable -> 17,700*0.10 + (67,450-17,700)*0.12 + (70,000-67,450)*0.22
    // = 1,770 + 5,970 + 561 = 8,301.00
    const hoh = calculateOrdinaryIncomeTax('hoh', '70000');
    expect(hoh.tax.toFixed(2)).toBe('8301.00');
    expect(hoh.marginalRate.toFixed(2)).toBe('0.22');
  });
});

describe('2026 Long-Term Capital Gains Stacking Algorithm', () => {
  it('stacks LTCG across 0% -> 15% -> 20% thresholds for single filer', () => {
    // Ordinary taxable income = $40,000
    // Taxable LTCG = $520,000 -> stackEnd = $560,000
    // 0% band: [40,000, 49,450] = $9,450 -> $0
    // 15% band: [49,450, 545,500] = $496,050 * 0.15 = $74,407.50
    // 20% band: [545,500, 560,000] = $14,500 * 0.20 = $2,900.00
    // Total = $77,307.50
    const tax = calculateLtcgTax('single', '40000', '520000');
    expect(tax.toFixed(2)).toBe('77307.50');
  });

  it('stacks LTCG for MFJ across 0% ($98,900) and 15% ($613,700) thresholds', () => {
    // Ordinary taxable income = $80,000, LTCG = $40,000 -> stackEnd = $120,000
    // 0% band: [80,000, 98,900] = $18,900 -> $0
    // 15% band: [98,900, 120,000] = $21,100 * 0.15 = $3,165.00
    const tax = calculateLtcgTax('mfj', '80000', '40000');
    expect(tax.toFixed(2)).toBe('3165.00');
  });

  it('absorbs LTCG with unused standard deduction when ordinary income is below deduction', () => {
    // Single: $10,000 ordinary income, $16,100 standard deduction -> $6,100 unused deduction
    // LTCG = $60,000 -> total taxable = $53,900 (all LTCG)
    // 0% band: $49,450 -> $0; 15% band: ($53,900 - $49,450) = $4,450 * 0.15 = $667.50
    const result = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '10000',
      longTermProceedsUSD: '60000',
      longTermReportedBasisUSD: '0',
      longTermTrueBasisUSD: '50000',
    });

    expect(result.blankBasis.ordinaryTaxableIncomeUSD).toBe('0.00');
    expect(result.blankBasis.taxableLtcgUSD).toBe('53900.00');
    expect(result.blankBasis.ltcgTaxUSD).toBe('667.50');
    expect(result.reconstructedBasis.totalTaxableIncomeUSD).toBe('3900.00');
    expect(result.reconstructedBasis.ltcgTaxUSD).toBe('0.00');
  });

  it('caps net capital loss deduction against ordinary income at $3,000 ($1,500 MFS)', () => {
    const singleLoss = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '50000',
      shortTermProceedsUSD: '10000',
      shortTermReportedBasisUSD: '0',
      shortTermTrueBasisUSD: '20000', // -$10,000 loss -> capped at -$3,000
    });
    expect(singleLoss.reconstructedBasis.magiUSD).toBe('47000.00');

    const mfsLoss = calculate2026TaxComparison({
      filingStatus: 'mfs',
      ordinaryIncomeUSD: '50000',
      shortTermProceedsUSD: '10000',
      shortTermReportedBasisUSD: '0',
      shortTermTrueBasisUSD: '20000', // -$10,000 loss -> capped at -$1,500
    });
    expect(mfsLoss.reconstructedBasis.magiUSD).toBe('48500.00');
  });
});

describe('3.8% NIIT Boundaries', () => {
  it('returns $0 at exact MAGI threshold and applies 3.8% above threshold', () => {
    // Single ($200,000)
    expect(calculateNiit('single', '200000', '50000').toFixed(2)).toBe('0.00');
    expect(calculateNiit('single', '200100', '50000').toFixed(2)).toBe('3.80');

    // HoH ($200,000)
    expect(calculateNiit('hoh', '200000', '50000').toFixed(2)).toBe('0.00');
    expect(calculateNiit('hoh', '210000', '50000').toFixed(2)).toBe('380.00');

    // MFJ ($250,000)
    expect(calculateNiit('mfj', '250000', '50000').toFixed(2)).toBe('0.00');
    expect(calculateNiit('mfj', '270000', '50000').toFixed(2)).toBe('760.00');

    // MFS ($125,000)
    expect(calculateNiit('mfs', '125000', '50000').toFixed(2)).toBe('0.00');
    expect(calculateNiit('mfs', '135000', '50000').toFixed(2)).toBe('380.00');
  });

  it('uses min(NII, MAGI - threshold) when NII is smaller than excess MAGI', () => {
    // Single MAGI = $250,000 (excess = $50,000), but NII is only $12,000
    // NIIT = 12,000 * 0.038 = $456.00
    expect(calculateNiit('single', '250000', '12000').toFixed(2)).toBe(
      '456.00'
    );
  });
});

describe('2026 Uncapped ACA 400% FPL Subsidy Cliff', () => {
  it('computes exact 2026 400% FPL thresholds by household size', () => {
    expect(getAca400FplCliff2026(1).toFixed(2)).toBe('62600.00');
    expect(getAca400FplCliff2026(2).toFixed(2)).toBe('84600.00');
    expect(getAca400FplCliff2026(4).toFixed(2)).toBe('128600.00');
  });

  it('triggers 100% uncapped clawback when blank basis crosses $62,600 cliff', () => {
    // At exact $62,600 reconstructed MAGI -> NOT crossed; $62,601 blank MAGI -> crossed!
    const crossed = evaluateAcaCliff(
      { enabled: true, householdSize: 1, estimatedAnnualAptcUSD: '6400' },
      '62600',
      '62601'
    );
    expect(crossed.cliffThresholdUSD).toBe('62600.00');
    expect(crossed.cliffCrossed).toBe(true);
    expect(crossed.alreadyAboveCliff).toBe(false);
    expect(crossed.avoidableClawbackUSD).toBe('6400.00');
  });

  it('reports zero avoidable clawback if reconstructed MAGI is already above cliff', () => {
    const alreadyOver = evaluateAcaCliff(
      { enabled: true, householdSize: 1, estimatedAnnualAptcUSD: '6400' },
      '62601',
      '80000'
    );
    expect(alreadyOver.cliffCrossed).toBe(false);
    expect(alreadyOver.alreadyAboveCliff).toBe(true);
    expect(alreadyOver.avoidableClawbackUSD).toBe('0.00');
  });

  it('integrates ACA cliff clawback + NIIT + Cap Gains into totalAvoidableOverpaymentUSD', () => {
    const res = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '55000',
      longTermProceedsUSD: '20000',
      longTermReportedBasisUSD: '0',
      longTermTrueBasisUSD: '15000', // true MAGI = 60,000 <= 62,600; blank MAGI = 75,000 > 62,600
      aca: {
        enabled: true,
        householdSize: 1,
        estimatedAnnualAptcUSD: '5200',
      },
    });

    expect(res.acaCliff.cliffCrossed).toBe(true);
    expect(res.acaCliff.avoidableClawbackUSD).toBe('5200.00');
    expect(
      new Decimal(res.totalAvoidableOverpaymentUSD).eq(
        new Decimal(res.federalCapGainsTaxDiffUSD)
          .plus(res.niitDiffUSD)
          .plus(res.acaCliff.avoidableClawbackUSD)
      )
    ).toBe(true);
  });

  it('preserves Decimal precision without IEEE-754 float drift', () => {
    // 0.10 + 0.20 = 0.30 exact
    const res = calculate2026TaxComparison({
      filingStatus: 'single',
      ordinaryIncomeUSD: '100000.10',
      shortTermProceedsUSD: '100000.20',
      shortTermReportedBasisUSD: '0',
      shortTermTrueBasisUSD: '100000.00',
    });
    expect(res.blankBasis.magiUSD).toBe('200000.30');
    expect(res.reconstructedBasis.magiUSD).toBe('100000.30');
  });
});
