import React from 'react';
import {
  PieChart,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Coins,
  ArrowUpRight,
  ArrowDownLeft,
  AlertTriangle,
} from 'lucide-react';
import { UserAccountMetrics, UserPosition, Market } from '../lib/api.js';
import { formatCurrency, formatNumber, formatPercent } from '../lib/formatters.js';

interface PortfolioViewProps {
  account: UserAccountMetrics | null;
  positions: UserPosition[];
  markets: Market[];
  onOpenActionModal: (
    type: 'supply' | 'withdraw' | 'deposit_col' | 'withdraw_col' | 'borrow' | 'repay',
    market: Market
  ) => void;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  account,
  positions,
  markets,
  onOpenActionModal,
}) => {
  const supplies = positions.filter((p) => p.supply_shares > 0);
  const borrows = positions.filter((p) => p.debt_amount > 0);
  const collateralPositions = positions.filter((p) => p.collateral_amount > 0);

  const hf = account?.healthFactor || 9999.0;
  let hfColor = 'text-emerald-400';
  let hfBg = 'bg-emerald-500/10 border-emerald-500/20';
  let hfLabel = 'Safe & Well-Collateralized';

  if (hf < 1.0) {
    hfColor = 'text-rose-400';
    hfBg = 'bg-rose-500/10 border-rose-500/30';
    hfLabel = 'CRITICAL: Position Liquidatable!';
  } else if (hf < 1.5) {
    hfColor = 'text-amber-400';
    hfBg = 'bg-amber-500/10 border-amber-500/30';
    hfLabel = 'Moderate Liquidation Risk';
  }

  return (
    <div className="space-y-8">
      {/* Account Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Total Collateral */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            <span>Total Collateral</span>
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="text-3xl font-extrabold text-white">
            {account ? formatCurrency(account.totalCollateralUsd) : '$0.00'}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Borrow power: {account ? formatCurrency(account.borrowingPowerUsd) : '$0.00'}
          </div>
        </div>

        {/* Total Borrowed */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            <span>Total Borrowed</span>
            <Coins className="h-4 w-4 text-blue-400" />
          </div>
          <div className="text-3xl font-extrabold text-white">
            {account ? formatCurrency(account.totalDebtUsd) : '$0.00'}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Available to borrow: {account ? formatCurrency(account.availableBorrowUsd) : '$0.00'}
          </div>
        </div>

        {/* Health Factor */}
        <div className={`border rounded-2xl p-5 shadow-sm ${hfBg}`}>
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider mb-2">
            <span className={hfColor}>Health Factor</span>
            {hf < 1.0 ? (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            ) : hf < 1.5 ? (
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            )}
          </div>
          <div className={`text-3xl font-extrabold ${hfColor}`}>
            {hf > 100 ? '∞' : hf.toFixed(2)}
          </div>
          <div className={`mt-2 text-xs font-semibold ${hfColor}`}>
            {hfLabel}
          </div>
        </div>

        {/* Liquidation Threshold */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            <span>Liquidation Threshold</span>
            <TrendingUp className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="text-3xl font-extrabold text-white">
            {account ? formatCurrency(account.liquidationThresholdUsd) : '$0.00'}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Liquidation occurs if debt exceeds this limit
          </div>
        </div>
      </div>

      {/* Supplies and Borrows Dual View */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Supplied Assets */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                <ArrowDownLeft className="h-5 w-5 text-emerald-400" />
                <span>Your Supplied Assets</span>
              </h3>
              <span className="text-xs text-slate-400 font-semibold">{supplies.length} Assets</span>
            </div>

            {supplies.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                No assets currently supplied. Supply assets to earn lending yield.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {supplies.map((item) => {
                  const market = markets.find((m) => m.asset_address === item.asset_address);
                  return (
                    <div
                      key={item.asset_address}
                      className="py-4 flex items-center justify-between hover:bg-slate-800/20 px-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="h-9 w-9 rounded-xl bg-slate-800 flex items-center justify-center font-bold text-white">
                          {item.symbol.slice(0, 1)}
                        </div>
                        <div>
                          <div className="font-bold text-white text-sm">{item.symbol}</div>
                          <div className="text-xs text-emerald-400 font-semibold">
                            APY: {market ? formatPercent(market.rates.supplyApy) : '0%'}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-white">
                          {formatNumber(item.supply_shares)} {item.symbol}
                        </div>
                        <div className="text-xs text-slate-400">
                          {formatCurrency(item.supplied_usd)}
                        </div>
                      </div>

                      {market && (
                        <div className="ml-4 flex items-center space-x-2">
                          <button
                            onClick={() => onOpenActionModal('withdraw', market)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Withdraw
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Borrowed Assets */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                <ArrowUpRight className="h-5 w-5 text-blue-400" />
                <span>Your Borrowed Debts</span>
              </h3>
              <span className="text-xs text-slate-400 font-semibold">{borrows.length} Assets</span>
            </div>

            {borrows.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                No active loans. You can borrow against your deposited collateral.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {borrows.map((item) => {
                  const market = markets.find((m) => m.asset_address === item.asset_address);
                  return (
                    <div
                      key={item.asset_address}
                      className="py-4 flex items-center justify-between hover:bg-slate-800/20 px-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="h-9 w-9 rounded-xl bg-slate-800 flex items-center justify-center font-bold text-white">
                          {item.symbol.slice(0, 1)}
                        </div>
                        <div>
                          <div className="font-bold text-white text-sm">{item.symbol}</div>
                          <div className="text-xs text-blue-400 font-semibold">
                            Borrow APY: {market ? formatPercent(market.rates.borrowApy) : '0%'}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-white">
                          {formatNumber(item.debt_amount)} {item.symbol}
                        </div>
                        <div className="text-xs text-slate-400">
                          {formatCurrency(item.debt_usd)}
                        </div>
                      </div>

                      {market && (
                        <div className="ml-4 flex items-center space-x-2">
                          <button
                            onClick={() => onOpenActionModal('repay', market)}
                            className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-xs font-semibold cursor-pointer"
                          >
                            Repay
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

