import React, { useState, useEffect } from 'react';
import { Flame, ShieldAlert, ArrowRight, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { getAtRiskPositions, executeLiquidation, Market } from '../lib/api.js';
import { formatCurrency, formatAddress, formatNumber } from '../lib/formatters.js';

interface LiquidationViewProps {
  markets: Market[];
  activePersona: any;
  onRefresh: () => void;
}

export const LiquidationView: React.FC<LiquidationViewProps> = ({
  markets,
  activePersona,
  onRefresh,
}) => {
  const [atRisk, setAtRisk] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [liquidating, setLiquidating] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchAtRisk = async () => {
    try {
      setLoading(true);
      const data = await getAtRiskPositions();
      setAtRisk(data.atRiskPositions || []);
    } catch (err: any) {
      console.error('Error loading at risk positions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAtRisk();
  }, []);

  const handleLiquidate = async (account: any) => {
    try {
      setLiquidating(account.user_address);
      setSuccessMsg(null);
      setErrorMsg(null);

      // Find debt and collateral assets
      const debtPos = account.positions.find((p: any) => p.borrow_amount > 0);
      const colPos = account.positions.find((p: any) => p.collateral_amount > 0);

      if (!debtPos || !colPos) {
        throw new Error('Unable to resolve debt or collateral asset for this position');
      }

      // Cover 50% close factor
      const debtToCover = debtPos.borrow_amount * 0.5;

      const res = await executeLiquidation(
        {
          borrower: account.user_address,
          debt_asset: debtPos.asset_address,
          collateral_asset: colPos.asset_address,
          debt_to_cover: debtToCover,
        },
        activePersona ? activePersona.role || activePersona.wallet : 'charlie'
      );

      setSuccessMsg(
        `Successfully liquidated ${debtToCover.toFixed(2)} ${debtPos.symbol} of debt! Seized ${res.collateralSeized.toFixed(2)} ${colPos.symbol} (Liquidator reward: ${res.liquidatorReward.toFixed(2)} ${colPos.symbol}).`
      );
      await fetchAtRisk();
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message || 'Liquidation failed');
    } finally {
      setLiquidating(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Liquidation Engine Overview Banner */}
      <div className="bg-gradient-to-r from-rose-950/40 to-slate-900 border border-rose-900/40 rounded-2xl p-6">
        <div className="flex items-start space-x-4">
          <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-400 shrink-0">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Decentralized Liquidation Engine
            </h2>
            <p className="mt-1 text-sm text-slate-400 leading-relaxed">
              When a borrower's Health Factor drops below 1.0 (10,000 basis points), their position becomes insolvent.
              Any third-party liquidator can repay up to 50% (Close Factor) of the outstanding debt in exchange for seized collateral at an 8% discount.
            </p>
          </div>
        </div>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm flex items-center space-x-2">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center space-x-2">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* At-Risk Positions Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center space-x-2">
              <ShieldAlert className="h-5 w-5 text-rose-400" />
              <span>Unhealthy Positions Eligible for Liquidation</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Positions with Health Factor &lt; 1.00 can be seized immediately.
            </p>
          </div>
          <button
            onClick={fetchAtRisk}
            disabled={loading}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Scan</span>
          </button>
        </div>

        {atRisk.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto mb-2" />
            <p className="font-semibold text-slate-300">All protocol accounts are currently solvent and healthy.</p>
            <p className="text-xs text-slate-500 mt-1">
              No positions are currently below the 1.00 liquidation threshold.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {atRisk.map((pos) => {
              const hf = parseFloat(pos.health_factor);
              const debtPos = pos.positions.find((p: any) => p.borrow_amount > 0);
              const colPos = pos.positions.find((p: any) => p.collateral_amount > 0);

              return (
                <div key={pos.user_address} className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 hover:bg-slate-800/20 transition-colors">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-mono font-bold text-white">
                        {formatAddress(pos.user_address, 6)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/30 text-rose-400 text-xs font-bold font-mono">
                        HF: {hf.toFixed(4)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 flex items-center space-x-4">
                      <span>Total Collateral: <strong className="text-white">{formatCurrency(pos.total_collateral_usd)}</strong></span>
                      <span>Total Debt: <strong className="text-white">{formatCurrency(pos.total_debt_usd)}</strong></span>
                    </div>
                  </div>

                  {debtPos && colPos && (
                    <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl text-xs space-y-1 font-mono">
                      <div className="text-slate-400">
                        Debt to repay (50% max): <strong className="text-blue-400">{(debtPos.borrow_amount * 0.5).toFixed(2)} {debtPos.symbol}</strong>
                      </div>
                      <div className="text-slate-400">
                        Seized collateral reward: <strong className="text-emerald-400">+{(debtPos.borrow_amount * 0.5 * 1.08 / colPos.oracle_price_usd).toFixed(2)} {colPos.symbol}</strong>
                      </div>
                    </div>
                  )}

                  <button
                    disabled={liquidating === pos.user_address}
                    onClick={() => handleLiquidate(pos)}
                    className="w-full md:w-auto px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/20 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Flame className="h-4 w-4" />
                    <span>
                      {liquidating === pos.user_address ? 'Liquidating On-Chain...' : 'Liquidate Position'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

