# PROTOCOL SPECIFICATION — STELLAR LEND

This document outlines the formal mathematical, accounting, and algorithmic specification of the **Stellar Lend** non-custodial decentralized lending protocol implemented on Stellar via Soroban smart contracts.

---

## 1. Mathematical Constants & Notation

All interest rates, shares, and ratios are calculated using integer fixed-point arithmetic with $10^7$ scaling factor (7 decimal places, matching Stellar asset stroop precision: $1.0 = 10,000,000$).

| Constant | Symbol | Value | Description |
| :--- | :--- | :--- | :--- |
| **BPS Scale** | $S_{bps}$ | $10,000$ | Basis point scaling ($100\% = 10,000$ bps) |
| **Price Decimals** | $d_p$ | $10^7$ | Oracle price scaling ($10,000,000 = \$1.0000000$) |
| **Precision Scale** | $P$ | $10^7$ | Fixed-point unit ($1.0 = 10,000,000$) |
| **Seconds per Year** | $T_{year}$ | $31,536,000$ | Standard financial year ($365 \times 86,400$) |
| **Staleness Threshold** | $T_{stale}$ | $600$ | Maximum age of oracle price feed in seconds |

---

## 2. Pool Accounting & Index Accrual

### 2.1 Pool Utilization
For each reserve asset $i$, utilization $U_i$ represents the proportion of supplied capital currently borrowed:

$$U_i = \begin{cases} 0 & \text{if } D_i + B_i = 0 \\ \frac{B_i}{D_i + B_i} & \text{otherwise} \end{cases}$$

Where:
- $D_i$: Available cash / unborrowed deposited liquidity.
- $B_i$: Total active principal and accrued debt borrowed from reserve $i$.

### 2.2 Piecewise Two-Slope Interest Rate Model
Borrow interest rates follow a kinked linear curve optimized to maintain liquidity while incentivizing repayments when utilization crosses the optimal target $U_{opt,i}$:

$$R_{borrow,i}(U_i) = \begin{cases} 
R_{base,i} + \frac{U_i}{U_{opt,i}} \cdot R_{slope1,i} & \text{if } U_i \le U_{opt,i} \\ 
R_{base,i} + R_{slope1,i} + \frac{U_i - U_{opt,i}}{1.0 - U_{opt,i}} \cdot R_{slope2,i} & \text{if } U_i > U_{opt,i} 
\end{cases}$$

Where:
- $R_{base,i}$: Base borrow rate at zero utilization.
- $R_{slope1,i}$: Rate multiplier below the optimal utilization kink.
- $R_{slope2,i}$: Jump rate multiplier above the optimal kink to sharply discourage over-borrowing.
- $U_{opt,i}$: Target utilization kink (typically 80%).

### 2.3 Supply Interest Rate
Suppliers earn interest paid by borrowers, adjusted by protocol reserve fee deduction:

$$R_{supply,i}(U_i) = U_i \cdot R_{borrow,i}(U_i) \cdot (1 - RF_i)$$

Where:
- $RF_i$: Protocol reserve factor (e.g., $10\% = 1,000$ bps) transferred to protocol treasury.

### 2.4 Index Accrual Mathematics
Interest accrues discretely per ledger timestamp change $\Delta t = t_{now} - t_{last}$.

The cumulative borrow index $I_{borrow,i}$ scales as:

$$I_{borrow,i}(t_{now}) = I_{borrow,i}(t_{last}) \cdot \left(1 + \frac{R_{borrow,i}(U_i) \cdot \Delta t}{T_{year}}\right)$$

The cumulative supply index $I_{supply,i}$ scales as:

$$I_{supply,i}(t_{now}) = I_{supply,i}(t_{last}) \cdot \left(1 + \frac{R_{supply,i}(U_i) \cdot \Delta t}{T_{year}}\right)$$

Total outstanding reserve debt updates according to:

$$B_i(t_{now}) = B_i(t_{last}) \cdot \left(1 + \frac{R_{borrow,i}(U_i) \cdot \Delta t}{T_{year}}\right)$$

---

## 3. Collateral & Borrowing Power

### 3.1 Valuation Functions
Asset amounts $A_i$ are normalized to USD value $V_i$ via SEP-40 price feeds:

$$V_i = \frac{A_i \cdot P_i}{10^{d_i}}$$

Where $P_i$ is the unit price in USD with 7 decimals, and $d_i$ is the asset token decimals.

### 3.2 Total Collateral & Liquidation Threshold Value
For a user account $u$:

$$\text{Collateral Value } C_{total}(u) = \sum_{i \in \text{Collaterals}} V_i(u)$$

$$\text{Borrowing Power } BP(u) = \sum_{i \in \text{Collaterals}} V_i(u) \cdot LTV_i$$

$$\text{Liquidation Threshold Value } LT(u) = \sum_{i \in \text{Collaterals}} V_i(u) \cdot \theta_{liq,i}$$

Where:
- $LTV_i$: Maximum Loan-to-Value allowed for borrowing (e.g., 75%).
- $\theta_{liq,i}$: Liquidation threshold percentage (e.g., 80%). Always $\theta_{liq,i} > LTV_i$.

### 3.3 Total Debt
$$D_{total}(u) = \sum_{j \in \text{Borrows}} V_j^{borrowed}(u)$$

---

## 4. Health Factor & Solvency

The Health Factor ($HF$) represents the relative solvency of a borrowing position:

$$HF(u) = \begin{cases} \infty & \text{if } D_{total}(u) = 0 \\ \frac{LT(u)}{D_{total}(u)} & \text{if } D_{total}(u) > 0 \end{cases}$$

### 4.1 Invariant Rules
1. **Borrow Operation**: Permitted if and only if:
   $$D_{total}(u) + V_{new} \le BP(u) \iff HF_{post}(u) \ge \frac{\min(\theta_{liq})}{\max(LTV)} > 1.0$$
2. **Collateral Withdrawal**: Permitted if and only if:
   $$D_{total}(u) = 0 \quad \text{OR} \quad HF_{post}(u) \ge 1.0000000$$
3. **Liquidation Eligibility**: An account is vulnerable to liquidation if and only if:
   $$HF(u) < 1.0000000$$

---

## 5. Liquidation Engine

When $HF(u) < 1.0$, third-party liquidators may repay up to the **Close Factor** ($CF$) of the borrower's debt in exchange for an equivalent value of collateral plus a **Liquidation Bonus** ($\beta_{liq}$).

### 5.1 Maximum Repayable Debt
$$D_{repay}^{max} = D_j(u) \cdot CF_j$$

Default protocol parameter: $CF = 50\% = 5,000$ bps.

### 5.2 Collateral Seized Calculation
For an actual debt repayment $D_{repay} \le D_{repay}^{max}$ of asset $j$:

$$V_{repaid} = \frac{D_{repay} \cdot P_j}{10^{d_j}}$$

The gross value of collateral asset $k$ seized by the liquidator is:

$$V_{seized} = V_{repaid} \cdot (1 + \beta_{liq,k})$$

Where $\beta_{liq,k}$ is the reserve's liquidation incentive bonus (typically $5\% - 8\%$).

The seized raw collateral amount $A_k^{seized}$ transferred to the liquidator is:

$$A_k^{seized} = \frac{V_{seized} \cdot 10^{d_k}}{P_k} = \frac{D_{repay} \cdot P_j \cdot (1 + \beta_{liq,k}) \cdot 10^{d_k}}{P_k \cdot 10^{d_j}}$$

### 5.3 Bad Debt Prevention
If the total collateral value remaining is insufficient to cover the liquidation bonus:

$$A_k^{seized} = \min(A_k^{available}(u), A_k^{calculated})$$

Any residual unbacked debt is marked as protocol bad debt and socialized against the protocol reserve insurance fund.

---

## 6. Token Exchange Rates & Protocol Shares

Stellar Lend tracks deposit liquidity via minting and burning interest-bearing liquidity shares ($S_i$):

### 6.1 Deposit Minting
$$\Delta S_i = \begin{cases} \Delta A_i & \text{if } S_{total,i} = 0 \\ \frac{\Delta A_i \cdot S_{total,i}}{D_i + B_i} & \text{otherwise} \end{cases}$$

### 6.2 Withdrawal Burning
$$\Delta A_i = \frac{\Delta S_i \cdot (D_i + B_i)}{S_{total,i}}$$

Where:
- $\Delta A_i$: Underlying token amount deposited or withdrawn.
- $\Delta S_i$: Protocol share tokens minted or burned.
- $S_{total,i}$: Total protocol shares outstanding for reserve $i$.

