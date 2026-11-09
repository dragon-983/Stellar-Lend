import React from 'react';
import { ShieldAlert, BookOpen, Cpu, CheckCircle2, AlertTriangle, Scale } from 'lucide-react';

export const AnalyticsView: React.FC = () => {
  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center space-x-3 mb-4">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Protocol Risk Disclosures & Architecture Specifications
            </h2>
            <p className="text-sm text-slate-400">
              Understanding the economic mechanics, risk parameters, and financial safeguards of Stellar Lend.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
          {/* Card 1: Interest Rate Model */}
          <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-5 space-y-3">
            <div className="flex items-center space-x-2 text-cyan-400 font-bold text-sm">
              <Cpu className="h-4 w-4" />
              <span>Piecewise Kinked Interest Rate Curve</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Borrow rates are calculated as a piecewise function of capital utilization ($U$):
            </p>
            <div className="bg-slate-900 p-3 rounded-lg font-mono text-[11px] text-slate-300 space-y-1">
              <div>U &le; U_optimal: R = Base + (U / U_opt) * Slope1</div>
              <div>U &gt; U_optimal: R = Base + Slope1 + ((U - U_opt) / (1 - U_opt)) * Slope2</div>
              <div>Supply Rate = Borrow Rate * U * (1 - Reserve_Factor)</div>
            </div>
            <p className="text-xs text-slate-400">
              When utilization exceeds optimal capacity (80%), Slope 2 kicks in steeply (up to 75-80% APY) to incentivize new deposits and debt repayment.
            </p>
          </div>

          {/* Card 2: Liquidation Protocol */}
          <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-5 space-y-3">
            <div className="flex items-center space-x-2 text-rose-400 font-bold text-sm">
              <Scale className="h-4 w-4" />
              <span>Liquidation & Health Factor Formulas</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Account solvency is evaluated by Health Factor ($HF$):
            </p>
            <div className="bg-slate-900 p-3 rounded-lg font-mono text-[11px] text-slate-300 space-y-1">
              <div>HF = &sum;(Collateral_USD * Liq_Threshold) / Total_Debt_USD</div>
              <div>HF &lt; 1.00 &rArr; Position is immediately liquidatable</div>
              <div>Close Factor = 50% max debt covered per tx</div>
              <div>Liquidation Bonus = +5% to +8% bonus seized</div>
            </div>
            <p className="text-xs text-slate-400">
              Liquidators earn the collateral discount minus a 2% protocol reserve fee, ensuring the protocol remains 100% solvent.
            </p>
          </div>
        </div>
      </div>

      {/* Disclosures Matrix */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center space-x-2">
          <ShieldAlert className="h-5 w-5 text-amber-400" />
          <span>Core Risk Invariants</span>
        </h3>

        <div className="space-y-3 text-xs text-slate-300">
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start space-x-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">Strict Smart Contract Authorization:</strong> All operations enforce Soroban's native <code className="text-cyan-400">require_auth()</code>. No third party or server can access or move assets without explicit cryptographic signature.
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start space-x-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">SEP-40 Price Oracle Staleness Rejection:</strong> Price data older than 600 seconds (10 minutes) or non-positive values are rejected on-chain, halting borrowing safely until fresh feeds are available.
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start space-x-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">Collateral Withdrawal Invariant:</strong> You cannot withdraw collateral if your resulting Health Factor would drop below 1.0. Debt must be repaid first.
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start space-x-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">Emergency Admin Controls:</strong> The protocol admin can pause contract operations in the event of upstream market turmoil, preventing new borrows or withdrawals while preserving existing balances.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

