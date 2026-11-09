import React, { useState } from 'react';
import { Layers, ArrowDownLeft, ArrowUpRight, Info, Sliders } from 'lucide-react';
import { Market } from '../lib/api.js';
import { formatCurrency, formatNumber, formatPercent } from '../lib/formatters.js';

interface MarketsViewProps {
  markets: Market[];
  onOpenActionModal: (type: 'supply' | 'borrow', market: Market) => void;
}

export const MarketsView: React.FC<MarketsViewProps> = ({
  markets,
  onOpenActionModal,
}) => {
  const [selectedAsset, setSelectedAsset] = useState<string>(
    markets[0]?.asset_address || ''
  );

  const activeMarket =
    markets.find((m) => m.asset_address === selectedAsset) || markets[0];

  return (
    <div className="space-y-8">
      {/* Markets Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">Protocol Reserves & Risk Matrix</h2>
              <p className="text-sm text-slate-400">
                Institutional risk parameters, liquidation thresholds, and utilization rates.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950 text-xs uppercase font-semibold text-slate-400 tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-4 px-6">Asset</th>
                <th className="py-4 px-6">Oracle Price</th>
                <th className="py-4 px-6">Total Supplied</th>
                <th className="py-4 px-6">Total Borrowed</th>
                <th className="py-4 px-6">Utilization</th>
                <th className="py-4 px-6 text-emerald-400">Supply APY</th>
                <th className="py-4 px-6 text-blue-400">Borrow APY</th>
                <th className="py-4 px-6">Max LTV</th>
                <th className="py-4 px-6">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {markets.map((market) => {
                const utilPct = market.rates.utilization * 100;
                return (
                  <tr key={market.asset_address} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-4 px-6">
                      <div className="flex items-center space-x-3">
                        <div className="h-9 w-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-white">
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
                      <div className="text-white font-semibold">
                        {formatNumber(market.total_supplied)} {market.symbol}
                      </div>
                      <div className="text-xs text-slate-400">
                        {formatCurrency(market.suppliedUsd)}
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="text-white font-semibold">
                        {formatNumber(market.total_borrowed)} {market.symbol}
                      </div>
                      <div className="text-xs text-slate-400">
                        {formatCurrency(market.borrowedUsd)}
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-white">{formatPercent(utilPct)}</span>
                      </div>
                      <div className="w-24 bg-slate-800 rounded-full h-1.5 mt-1 overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full ${
                            utilPct > 80 ? 'bg-amber-400' : 'bg-cyan-500'
                          }`}
                          style={{ width: `${Math.min(100, utilPct)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-4 px-6 font-bold text-emerald-400">
                      {formatPercent(market.rates.supplyApy)}
                    </td>
                    <td className="py-4 px-6 font-bold text-blue-400">
                      {formatPercent(market.rates.borrowApy)}
                    </td>
                    <td className="py-4 px-6">
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300">
                        {(market.ltv / 100).toFixed(0)}%
                      </span>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => onOpenActionModal('supply', market)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-colors flex items-center space-x-1 cursor-pointer"
                        >
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                          <span>Supply</span>
                        </button>
                        <button
                          onClick={() => onOpenActionModal('borrow', market)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-xs font-semibold transition-colors flex items-center space-x-1 cursor-pointer"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          <span>Borrow</span>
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

      {/* Interactive Interest Rate Model Visualizer */}
      {activeMarket && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white tracking-tight">
                  Utilization-Based Interest Rate Model
                </h3>
                <p className="text-xs text-slate-400">
                  Kinked piecewise rate curve enforced on-chain by the Soroban smart contract.
                </p>
              </div>
            </div>

            {/* Asset Selector Tabs */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
              {markets.map((m) => (
                <button
                  key={m.asset_address}
                  onClick={() => setSelectedAsset(m.asset_address)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    (selectedAsset || markets[0]?.asset_address) === m.asset_address
                      ? 'bg-slate-800 text-cyan-400 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.symbol}
                </button>
              ))}
            </div>
          </div>

          {/* Model Parameters Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
            <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Base Rate</div>
              <div className="text-base font-bold text-white mt-0.5">
                {(activeMarket.base_rate / 100).toFixed(2)}%
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Optimal (Kink)</div>
              <div className="text-base font-bold text-indigo-400 mt-0.5">
                {(activeMarket.optimal_util / 100).toFixed(0)}%
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Slope 1 (Below)</div>
              <div className="text-base font-bold text-cyan-400 mt-0.5">
                +{(activeMarket.slope1 / 100).toFixed(2)}%
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Slope 2 (Above)</div>
              <div className="text-base font-bold text-amber-400 mt-0.5">
                +{(activeMarket.slope2 / 100).toFixed(2)}%
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Reserve Factor</div>
              <div className="text-base font-bold text-slate-300 mt-0.5">
                {(activeMarket.reserve_factor / 100).toFixed(0)}%
              </div>
            </div>
          </div>

          {/* Rate Curve Comparison Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Utilization</th>
                  <th className="py-2.5 px-4 text-blue-400">Borrow Rate (APY)</th>
                  <th className="py-2.5 px-4 text-emerald-400">Supply Rate (APY)</th>
                  <th className="py-2.5 px-4">Curve Regime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40 font-mono">
                {[0, 20, 40, 60, 80, 90, 100].map((u) => {
                  const util = u / 100;
                  const base = activeMarket.base_rate / 10000;
                  const opt = activeMarket.optimal_util / 10000;
                  const s1 = activeMarket.slope1 / 10000;
                  const s2 = activeMarket.slope2 / 10000;
                  const rf = activeMarket.reserve_factor / 10000;

                  let bRate = base;
                  let regime = 'Sub-Optimal (Slope 1)';
                  if (util <= opt) {
                    bRate = base + (opt > 0 ? (util / opt) * s1 : 0);
                  } else {
                    regime = 'Over-Utilized Surge (Slope 2)';
                    bRate = base + s1 + (1 - opt > 0 ? ((util - opt) / (1 - opt)) * s2 : s2);
                  }
                  const sRate = bRate * util * (1 - rf);

                  return (
                    <tr
                      key={u}
                      className={
                        u === activeMarket.optimal_util / 100
                          ? 'bg-indigo-500/10 font-bold text-white'
                          : ''
                      }
                    >
                      <td className="py-2.5 px-4">{u}%</td>
                      <td className="py-2.5 px-4 text-blue-400 font-semibold">
                        {(bRate * 100).toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 text-emerald-400 font-semibold">
                        {(sRate * 100).toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 text-slate-400 font-sans">
                        {u === activeMarket.optimal_util / 100 ? (
                          <span className="text-indigo-400 font-bold">★ Optimal Kink Target</span>
                        ) : (
                          regime
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

