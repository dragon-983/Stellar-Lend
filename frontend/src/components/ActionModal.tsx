import React, { useState } from 'react';
import { X, ArrowDownLeft, ArrowUpRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Market, UserAccountMetrics } from '../lib/api.js';
import { formatCurrency, formatPercent } from '../lib/formatters.js';

interface ActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'supply' | 'withdraw' | 'deposit_col' | 'withdraw_col' | 'borrow' | 'repay';
  market: Market | null;
  account: UserAccountMetrics | null;
  activePersona: any;
  onSubmit: (type: string, asset: string, amount: number) => Promise<void>;
}

export const ActionModal: React.FC<ActionModalProps> = ({
  isOpen,
  onClose,
  type,
  market,
  account,
  activePersona,
  onSubmit,
}) => {
  const [amount, setAmount] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !market) return null;

  const numAmount = parseFloat(amount) || 0;

  const getTitle = () => {
    switch (type) {
      case 'supply':
        return `Supply ${market.symbol}`;
      case 'withdraw':
        return `Withdraw ${market.symbol}`;
      case 'deposit_col':
        return `Deposit ${market.symbol} as Collateral`;
      case 'withdraw_col':
        return `Withdraw ${market.symbol} Collateral`;
      case 'borrow':
        return `Borrow ${market.symbol}`;
      case 'repay':
        return `Repay ${market.symbol} Debt`;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await onSubmit(type, market.asset_address, numAmount);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Transaction failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-9 w-9 rounded-xl bg-slate-800 flex items-center justify-center font-bold text-white text-base">
              {market.symbol.slice(0, 1)}
            </div>
            <div>
              <h3 className="font-bold text-white text-base">{getTitle()}</h3>
              <div className="text-xs text-slate-400">
                Oracle Price: {formatCurrency(market.oracle_price_usd)}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content & Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-start space-x-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1.5">
              <span>Amount</span>
              <span>Asset: {market.symbol}</span>
            </div>

            <div className="relative rounded-2xl bg-slate-950 border border-slate-800 focus-within:border-cyan-500 transition-colors">
              <input
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-transparent p-4 text-xl font-bold text-white placeholder-slate-600 focus:outline-none"
              />
              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center space-x-2">
                <span className="font-bold text-sm text-slate-300">{market.symbol}</span>
              </div>
            </div>

            {numAmount > 0 && (
              <div className="mt-2 text-right text-xs text-slate-400 font-mono">
                &asymp; {formatCurrency(numAmount * parseFloat(market.oracle_price_usd))} USD
              </div>
            )}
          </div>

          {/* Quick Info Box based on Action */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-2 text-slate-300">
            {type === 'supply' && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-400">Supply APY:</span>
                  <span className="font-bold text-emerald-400">{formatPercent(market.rates.supplyApy)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Yield Accrual:</span>
                  <span className="text-slate-200">Automatically compounds on-chain</span>
                </div>
              </>
            )}

            {type === 'borrow' && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-400">Borrow APY:</span>
                  <span className="font-bold text-blue-400">{formatPercent(market.rates.borrowApy)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Available Borrow Power:</span>
                  <span className="font-semibold text-white">
                    {account ? formatCurrency(account.availableBorrowUsd) : '$0.00'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Liquidation Threshold:</span>
                  <span className="font-semibold text-amber-400">{(market.liq_threshold / 100).toFixed(0)}%</span>
                </div>
              </>
            )}

            {type === 'withdraw_col' && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Health Factor:</span>
                  <span className="font-bold text-emerald-400">
                    {account ? (account.healthFactor > 100 ? '∞' : account.healthFactor.toFixed(2)) : '∞'}
                  </span>
                </div>
                <div className="text-[11px] text-amber-400/90 leading-tight">
                  Contract enforces that Health Factor must remain &ge; 1.00 after withdrawal.
                </div>
              </>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading || numAmount <= 0}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-sm shadow-lg shadow-cyan-500/25 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center space-x-2"
          >
            <span>{loading ? 'Submitting to Soroban...' : 'Confirm Transaction'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

