import React from 'react';
import {
  TrendingUp,
  Coins,
  ArrowUpRight,
  ArrowDownLeft,
  Percent,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { Market, ProtocolStats } from '../lib/api.js';
import { formatCurrency, formatPercent, formatNumber } from '../lib/formatters.js';

interface DashboardViewProps {
  stats: ProtocolStats | null;
  markets: Market[];
  onOpenActionModal: (type: 'supply' | 'borrow', market: Market) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  stats,
  markets,
  onOpenActionModal,
}) => {
  return (
    <div className="space-y-8">
      {/* Top Protocol KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            <span>Total Value Locked</span>
            <span className="p-1 rounded-lg bg-cyan-500/10 text-cyan-400">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="text-3xl font-extrabold text-white">
            {stats ? formatCurrency(stats.totalValueLockedUsd) : '$0.00'}
          </div>
          <div className="mt-2 text-xs text-slate-400 flex items-center space-x-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Across {markets.length} active reserve pools</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            <span>Total Borrowed</span>
            <span className="p-1 rounded-lg bg-blue-500/10 text-blue-400">
              <Coins className="h-4 w-4" />
            </span>
          </div>
          <div className="text-3xl font-extrabold text-white">
            {stats ? formatCurrency(stats.totalBorrowedUsd) : '$0.00'}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Available liquidity: {stats ? formatCurrency(stats.availableLiquidityUsd) : '$0.00'}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            <span>Avg Utilization</span>
            <span className="p-1 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <div className="text-3xl font-extrabold text-white">
            {stats ? formatPercent(stats.protocolUtilization) : '0.00%'}
          </div>
          <div className="mt-2 w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-cyan-500 to-indigo-500 h-1.5 rounded-full"
              style={{ width: `${Math.min(100, stats?.protocolUtilization || 0)}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            <span>Protocol Status</span>
            <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-emerald-400">
            Active & Healthy
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Price Oracle: SEP-40 Verified
          </div>
        </div>
      </div>

      {/* Markets Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Active Lending Markets</h2>
            <p className="text-sm text-slate-400">
              Real-time pool parameters, utilization rates, and dynamically compounding APYs.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {markets.map((market) => {
            const utilPct = market.rates.utilization * 100;

            return (
              <div
                key={market.asset_address}
                className="bg-slate-950 border border-slate-800/90 rounded-2xl p-5 hover:border-slate-700 transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Asset Header */}
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-3">
                      <div className="h-10 w-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-lg text-white">
                        {market.symbol.slice(0, 1)}
                      </div>
                      <div>
                        <div className="font-bold text-base text-white flex items-center space-x-1.5">
                          <span>{market.symbol}</span>
                          <span className="text-xs font-normal text-slate-400">({market.name})</span>
                        </div>
                        <div className="text-xs font-mono text-cyan-400">
                          {formatCurrency(market.oracle_price_usd)}
                        </div>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                      LTV {(market.ltv / 100).toFixed(0)}%
                    </span>
                  </div>

                  {/* APY Cards */}
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="bg-slate-900/80 border border-slate-800/80 rounded-xl p-3">
                      <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
                        Supply APY
                      </div>
                      <div className="text-lg font-bold text-emerald-400 mt-0.5">
                        {formatPercent(market.rates.supplyApy)}
                      </div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800/80 rounded-xl p-3">
                      <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
                        Borrow APY
                      </div>
                      <div className="text-lg font-bold text-blue-400 mt-0.5">
                        {formatPercent(market.rates.borrowApy)}
                      </div>
                    </div>
                  </div>

                  {/* Pool Liquidity & Utilization */}
                  <div className="space-y-2 text-xs text-slate-400 mb-5">
                    <div className="flex justify-between">
                      <span>Total Supplied:</span>
                      <span className="font-semibold text-white">
                        {formatNumber(market.total_supplied)} {market.symbol}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Borrowed:</span>
                      <span className="font-semibold text-white">
                        {formatNumber(market.total_borrowed)} {market.symbol}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-1">
                      <span>Utilization:</span>
                      <span className="font-semibold text-cyan-400">
                        {formatPercent(utilPct)}
                      </span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full ${
                          utilPct > 80 ? 'bg-amber-400' : 'bg-cyan-500'
                        }`}
                        style={{ width: `${Math.min(100, utilPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Action Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    onClick={() => onOpenActionModal('supply', market)}
                    className="w-full py-2.5 px-3 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-300 font-semibold text-xs transition-colors flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    <span>Supply</span>
                  </button>
                  <button
                    onClick={() => onOpenActionModal('borrow', market)}
                    className="w-full py-2.5 px-3 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 font-semibold text-xs transition-colors flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>Borrow</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

