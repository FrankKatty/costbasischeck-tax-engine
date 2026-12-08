# `@costbasischeck/tax-engine`

**Deterministic 2026 US Federal Crypto Tax Overpayment Engine & Form 8949 (Boxes G–L) Router.**

Powering the browser-local diagnostic tools at **[CostBasisCheck.com](https://costbasischeck.com)** — built to help US digital asset taxpayers catch blank Box 1g / `$0.00` Form 1099-DA cost basis traps, Notice 2026-20 FIFO vs. HIFO gaps, and 2026 ACA 400% FPL subsidy cliff exposure before filing.

> **Disclaimer:** Educational data diagnostic & estimation library only. Not tax, legal, or accounting advice.

---

## Why This Exists

Starting with tax year **2026**, US digital asset brokers issue **IRS Form 1099-DA**. When crypto is transferred in from self-custody or another exchange, brokers routinely mark the sale as noncovered (**Box 9**) and leave **Box 1g (Cost Basis)** blank—or print **`$0.00`**. Filing those figures unadjusted taxes **100% of gross proceeds** and can push a taxpayer's MAGI over the uncapped 2026 **ACA 400% FPL cliff** (P.L. 119-21 § 71305).

We open-sourced the pure calculation & routing core so **CPAs, EAs, and developers** can independently audit every formula, tax bracket, and Form 8949 routing rule against IRS guidance.

- **Zero floating-point math**: All USD and tax calculations use [`decimal.js`](https://github.com/MikeMcl/decimal.js/) (`ROUND_HALF_UP`).
- **Zero network / zero state**: Pure TypeScript functions — runs identically in Node.js, Cloudflare Workers, or an isolated browser Web Worker (`connect-src 'none'`).
- **Live web tools**:
  - [1099-DA & Exchange CSV Checker](https://costbasischeck.com/us/1099-da-checker)
  - [2026 Tax Overpayment & ACA Cliff Calculator](https://costbasischeck.com/us/1099-da-overpayment-calculator)
  - [Form 8949 Box & Code Finder (G–L)](https://costbasischeck.com/us/form-8949-box-finder)
  - [Diagnostic Methodology & Rules (R1–R8)](https://costbasischeck.com/methodology)

---

## What's Inside

```text
src/
├── index.ts              # Public exports & TAX_ENGINE_VERSION
├── types.ts              # Input/output TypeScript interfaces
├── constants-2026.ts     # Rev. Proc. 2025-32 brackets, NIIT, ACA 400% FPL
├── decimal-utils.ts      # Deterministic decimal.js rounding helpers
├── tax-calculator.ts     # Ordinary, stacked LTCG, NIIT & ACA cliff engine
├── form-8949-router.ts   # 2026 Form 8949 Boxes G–L & Codes B/T/M router
└── __tests__/            # Unit tests for brackets, NIIT, ACA & Box routing
```

### Core Functions

- `calculate2026TaxComparison(input)` — Compares **unreconciled** (blank / `$0.00` basis) vs. **reconciled** (true cost basis) federal tax liability across:
  - 2026 ordinary income brackets & standard deductions (**Rev. Proc. 2025-32**)
  - Stacked 0% / 15% / 20% Long-Term Capital Gains brackets (`calculateLtcgTax`)
  - **3.8% Net Investment Income Tax (NIIT)** (`calculateNiit`)
  - **2026 ACA 400% FPL Cliff** (`evaluateAcaCliff`, `getAca400FplCliff2026`) under **P.L. 119-21 § 71305**
- `routeForm8949(input)` — Routes a 2026 digital asset disposal to the exact **Form 8949 Checkbox (`G`, `H`, `I`, `J`, `K`, `L`, or Exception 1)**, **Adjustment Code (`B`, `T`, `M`, or combined)**, and **Column (d)/(e)/(g)** values.

---

## Quick Example

```ts
import {
  calculate2026TaxComparison,
  routeForm8949,
} from '@costbasischeck/tax-engine';

// 1. Route a covered Form 1099-DA with literal $0.00 basis (Long-Term)
const routing = routeForm8949({
  received1099DA: true,
  basisReportedToIRS: true, // Box 2 checked
  isBrokerBasisAccurate: false,
  isBrokerHoldingPeriodAccurate: true,
  actualHoldingPeriod: 'long_term',
  holdingPeriodUnknown: false,
  isSummaryReporting: false,
  proceedsUSD: '15000',
  brokerBasisUSD: '0',
  trueBasisUSD: '9500',
});
// -> Box J, Code B, Column (g) adjustment: -$9,500.00
```

---

## Authoritative IRS References Implemented

| Rule / Constant | Primary Source |
| --- | --- |
| Digital Asset Broker Reporting & Form 1099-DA | IRC § 6045, Treasury Decision 10000 |
| 2026 Form 8949 Checkboxes G–L & Codes B, T, M | IRS Instructions for Form 8949 (2026) |
| Wallet-by-Wallet Basis Allocation | IRS Rev. Proc. 2024-28 |
| FIFO vs. HIFO / Specific ID Transition Relief | IRS Notice 2026-20 |
| 2026 Federal Brackets & Standard Deductions | IRS Rev. Proc. 2025-32 |
| 2026 ACA APTC Repayment Cap Repeal (400% FPL) | P.L. 119-21 § 71305 |

---

## Running Tests

```bash
pnpm install
npx vitest run
```

---

## Feedback & CPA/EA Review

If you are a US CPA, Enrolled Agent (EA), or tax software engineer and spot an edge case in our 2026 brackets, Form 8949 routing, or Notice 2026-20 logic, please open an issue or email **support@costbasischeck.com**. Confirmed methodology reviewers are credited on [costbasischeck.com/methodology](https://costbasischeck.com/methodology).

## License

MIT
