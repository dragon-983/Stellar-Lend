import React from 'react';
import { Sliders, ShieldCheck, ArrowDownLeft, ArrowUpRight, AlertCircle, Info } from 'lucide-react';
import { UserAccountMetrics, UserPosition, Market } from '../lib/api.js';
import { formatCurrency, formatNumber } from '../lib/formatters.js';

interface CollateralViewProps {
  account: UserAccountMetrics | null;
  positions: UserPosition[];
  markets: Market[];
  onOpenActionModal: (
    type: 'deposit_col' | 'withdraw_col',
    market: Market
  ) => void;
}

export const CollateralView: React.FC<CollateralViewProps> = ({
  account,
  positions,
  markets,
  onOpenActionModal,
}) => {
  return (
    <div className="space-y-8">
      {/* Information Header */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-start space-x-4">
          <div className="p-3 rounded-2xl bg-cyan-500/10 text-cyan-400 shrink-0">
            <Sliders className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Collateral Management & Borrowing Capacity
            </h2>
            <p className="mt-1 text-sm text-slate-400 leading-relaxed">
              Deposited collateral unlocks institutional borrowing capacity up to each asset's Loan-to-Value (LTV) limit.
              Withdrawals are mathematically protected: the Soroban contract rejects any withdrawal that would lower your Health Factor below 1.0.
            </p>
          </div>
        </div>
      </div>

      {/* Collateral Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">Collateral Assets</h3>
          <span className="text-xs font-mono text-cyan-400">
            Total Collateral Value: {account ? formatCurrency(account.totalCollateralUsd) : '$0.00'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950 text-xs uppercase font-semibold text-slate-400 tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-4 px-6">Asset</th>
                <th className="py-4 px-6">Oracle Price</th>
                <th className="py-4 px-6">Deposited Collateral</th>
                <th className="py-4 px-6">Max LTV</th>
                <th className="py-4 px-6">Liquidation Threshold</th>
                <th className="py-4 px-6">Liquidation Bonus</th>
                <th className="py-4 px-6">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {markets.map((market) => {
                const userPos = positions.find((p) => p.asset_address === market.asset_address);
                const colAmount = userPos?.collateral_amount || 0;
                const colUsd = userPos?.collateral_usd || 0;

                return (
                  <tr key={market.asset_address} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-4 px-6">
                      <div className="flex items-center space-x-3">
                        <div className="h-9 w-9 rounded-xl bg-slate-800 flex items-center justify-center font-bold text-white">
                          {market.symbol.slice(0, 1)}
                        </div>
                        <div>
                          <div className="font-bold text-white">{market.symbol}</div>
                          <div className="text-xs text-slate-400">{market.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6 font-mono font-semibold text-white">
                      {formatCurrency(market.oracle_price_usd)}
                    </td>
                    <td className="py-4 px-6">
                      <div className="text-white font-bold text-base">
                        {formatNumber(colAmount)} {market.symbol}
                      </div>
                      <div className="text-xs text-slate-400 font-mono">
                        {formatCurrency(colUsd)}
                      </div>
                    </td>
                    <td className="py-4 px-6 font-semibold text-cyan-400">
                      {(market.ltv / 100).toFixed(0)}%
                    </td>
                    <td className="py-4 px-6 font-semibold text-amber-400">
                      {(market.liq_threshold / 100).toFixed(0)}%
                    </td>
                    <td className="py-4 px-6 font-semibold text-emerald-400">
                      +{(market.liq_bonus / 100).toFixed(0)}%
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => onOpenActionModal('deposit_col', market)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold cursor-pointer"
                        >
                          Deposit
                        </button>
                        <button
                          disabled={colAmount <= 0}
                          onClick={() => onOpenActionModal('withdraw_col', market)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Withdraw
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

