# ECONOMIC MODEL & RISK PARAMETERS — STELLAR LEND

This document specifies the economic parameters, interest rate curves, risk configurations, and stress-testing methodologies for **Stellar Lend**.

---

## 1. Reserve Risk Parameters

Each market is calibrated according to its liquidity depth, volatility, and counterparty risk profile:

| Asset | Category | Decimals | Max LTV | Liq. Threshold ($\theta$) | Liq. Bonus ($\beta$) | Optimal Util. ($U_{opt}$) | Base APR ($R_0$) | Slope 1 ($R_1$) | Slope 2 ($R_2$) | Reserve Factor |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **USDC** | Stablecoin | 7 | 80% | 85% | 5.0% | 80% | 2.0% | 4.0% | 75.0% | 10.0% |
| **XLM** | Volatile Native | 7 | 65% | 75% | 8.0% | 70% | 3.0% | 6.0% | 100.0% | 15.0% |
| **EURC** | Stablecoin | 7 | 80% | 85% | 5.0% | 80% | 2.0% | 4.0% | 75.0% | 10.0% |

### Parameter Definitions:
- **Max LTV**: The maximum initial debt borrowing capacity granted per dollar of deposited collateral.
- **Liquidation Threshold**: The point at which an existing position becomes under-collateralized and eligible for liquidation.
- **Liquidation Bonus**: The discount penalty deducted from borrower collateral and paid to the liquidator as an economic bounty.
- **Reserve Factor**: The fraction of paid borrow interest retained in the protocol insurance treasury.

---

## 2. Piecewise Interest Rate Mechanics

The two-slope interest rate model enforces gentle rate progression during normal liquidity conditions and explosive spikes when pool cash is depleted:

```
Borrow APR
    ^
    |                                   / (Jump Slope 2: Up to 100%+)
    |                                 /
    |                               /
    |                             /
    |         (Slope 1: 4-6%)   /
    |                       . /
    |         . . . . . . . /
    |   . . .
  R0|----------------------->
    +-----------------------+--------------> Utilization %
    0%                     80%            100%
                        Optimal Kink
```

### Numerical Example: USDC Pool
- **Base Rate**: $2\%$
- **Slope 1**: $4\%$
- **Slope 2**: $75\%$
- **Optimal Kink**: $80\%$

1. **At 40% Utilization**:
   $$R_{borrow} = 2\% + \left(\frac{40\%}{80\%}\right) \times 4\% = 2\% + 2\% = 4.0\% \text{ APR}$$
   $$R_{supply} = 40\% \times 4.0\% \times (1 - 0.10) = 1.44\% \text{ APY}$$

2. **At 80% Utilization (Kink)**:
   $$R_{borrow} = 2\% + 4\% = 6.0\% \text{ APR}$$
   $$R_{supply} = 80\% \times 6.0\% \times 0.90 = 4.32\% \text{ APY}$$

3. **At 95% Utilization (Liquidity Squeeze)**:
   $$R_{borrow} = 2\% + 4\% + \left(\frac{95\% - 80\%}{100\% - 80\%}\right) \times 75\% = 6\% + \left(\frac{15}{20}\right) \times 75\% = 6\% + 56.25\% = 62.25\% \text{ APR}$$
   Borrowers are severely disincentivized from holding loans, creating strong market pressure to repay.

---

## 3. Liquidation Dynamics & Close Factor

### The 50% Close Factor
Stellar Lend caps the maximum proportion of debt that can be liquidated in a single transaction to **50%**.

#### Benefits of 50% Close Factor:
1. **Prevents Total Account Liquidation**: Protects borrowers from having their entire collateral liquidated due to transient market wicks.
2. **Mitigates Bad Debt Generation**: Reduces excessive collateral slippage in market down-moves.
3. **Restores Healthy Solvency**: A 50% debt reduction alongside collateral bonus deduction immediately brings the remaining account Health Factor back well above $1.20$.

---

## 4. Stress Testing & Extreme Market Scenarios

### Scenario A: XLM 50% Flash Crash
- **Setup**: Borrower Bob has $\$10,000$ worth of XLM collateral ($100,000$ XLM at $\$0.10$) and $\$6,500$ USDC borrowed.
- **Initial State**: $HF = \frac{\$10,000 \times 0.75}{\$6,500} = 1.1538$ (Healthy).
- **Price Shock**: XLM drops to $\$0.06$ (40% crash). Collateral value is now $\$6,000$.
- **New State**: $HF = \frac{\$6,000 \times 0.75}{\$6,500} = 0.6923$ (Severely Under-collateralized).
- **Liquidation**: Liquidator Charlie repays $50\%$ of debt: $\$3,250$ USDC.
  - Collateral seized: $\$3,250 \times 1.08 = \$3,510$ worth of XLM ($58,500$ XLM).
  - Remaining Collateral: $41,500$ XLM ($41,500 \times \$0.06 = \$2,490$).
  - Remaining Debt: $\$3,250$.
  - Post-Liquidation $HF = \frac{\$2,490 \times 0.75}{\$3,250} = 0.5746$.
  - A secondary liquidation of $50\%$ remaining debt ($1,625$) brings the account back to solvency.

### Scenario B: Bank Run / Liquidity Drain
- When utilization reaches $98\%$, borrow rates jump to $77\%+$.
- High supply APYs ($30\%-60\%$) attract external arbitrageurs and liquidity providers to deposit fresh capital, restoring withdrawal capacity for depositors.

