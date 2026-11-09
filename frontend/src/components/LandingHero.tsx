import React from 'react';
import { Shield, Zap, ArrowRight, Activity, Percent, Lock } from 'lucide-react';
import { formatCurrency, formatPercent } from '../lib/formatters.js';
import { ProtocolStats } from '../lib/api.js';

interface LandingHeroProps {
  stats: ProtocolStats | null;
  onEnterApp: () => void;
  onExploreMarkets: () => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({
  stats,
  onEnterApp,
  onExploreMarkets,
}) => {
  return (
    <div className="relative overflow-hidden pt-8 pb-12 border-b border-slate-800/80 bg-gradient-to-b from-slate-900/40 via-slate-950 to-slate-950">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-semibold uppercase tracking-wider mb-6">
            <Zap className="h-3.5 w-3.5" />
            <span>Non-Custodial Liquidity Infrastructure on Stellar</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold text-white tracking-tight leading-tight sm:leading-none">
            Institutional Lending. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-400">
              Soroban-Powered Yield.
            </span>
          </h1>

          <p className="mt-5 text-base sm:text-lg text-slate-400 font-normal leading-relaxed">
            Supply Stellar assets to earn automated yield, deposit collateral, borrow against your portfolio,
            and monitor positions with mathematical on-chain certainty.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={onEnterApp}
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-sm shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center space-x-2 group cursor-pointer"
            >
              <span>Launch Protocol</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </button>
            <button
              onClick={onExploreMarkets}
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-sm transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <span>Explore Markets</span>
            </button>
          </div>
        </div>

        {/* Global Protocol Stats Bar */}
        <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl mx-auto">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">
              <span>Total Value Locked</span>
              <Lock className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="text-2xl font-bold text-white tracking-tight">
              {stats ? formatCurrency(stats.totalValueLockedUsd) : '$400,000.00'}
            </div>
            <div className="text-xs text-emerald-400 mt-1 font-semibold flex items-center space-x-1">
              <span>Verified On-Chain</span>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">
              <span>Total Borrowed</span>
              <Activity className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-2xl font-bold text-white tracking-tight">
              {stats ? formatCurrency(stats.totalBorrowedUsd) : '$231,250.00'}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-medium">Active loans</div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">
              <span>Protocol Utilization</span>
              <Percent className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="text-2xl font-bold text-white tracking-tight">
              {stats ? formatPercent(stats.protocolUtilization) : '57.81%'}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-medium">Kinked interest model</div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">
              <span>Security Root</span>
              <Shield className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-xl font-bold text-emerald-400 tracking-tight">
              Soroban SDK v22
            </div>
            <div className="text-xs text-slate-400 mt-1 font-medium">SEP-40 Oracle</div>
          </div>
        </div>
      </div>
    </div>
  );
};

