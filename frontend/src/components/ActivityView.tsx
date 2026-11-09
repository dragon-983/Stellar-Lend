import React, { useState, useEffect } from 'react';
import { FileText, ExternalLink, RefreshCw, Filter } from 'lucide-react';
import { getProtocolEvents } from '../lib/api.js';
import { formatAddress, formatNumber } from '../lib/formatters.js';

export const ActivityView: React.FC = () => {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterType, setFilterType] = useState<string>('');

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await getProtocolEvents(filterType ? { type: filterType } : undefined);
      setEvents(res.events || []);
    } catch (err: any) {
      console.error('Error loading events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [filterType]);

  const getBadge = (type: string) => {
    switch (type) {
      case 'supply':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'withdraw':
        return 'bg-slate-800 text-slate-300 border-slate-700';
      case 'borrow':
        return 'bg-blue-500/10 text-blue-400 border-blue-500/30';
      case 'repay':
        return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30';
      case 'liquidate':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
      case 'collateral_deposit':
        return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30';
      case 'collateral_withdraw':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Cryptographic Protocol Activity Trail
              </h2>
              <p className="text-sm text-slate-400">
                Immutable, append-only log of all financial transitions and risk events on Stellar.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3 w-full sm:w-auto">
            <div className="flex items-center space-x-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
              <Filter className="h-4 w-4 text-slate-400" />
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="bg-transparent text-xs text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="">All Events</option>
                <option value="supply">Supplies</option>
                <option value="withdraw">Withdrawals</option>
                <option value="collateral_deposit">Collateral Deposits</option>
                <option value="collateral_withdraw">Collateral Withdrawals</option>
                <option value="borrow">Borrows</option>
                <option value="repay">Repayments</option>
                <option value="liquidate">Liquidations</option>
              </select>
            </div>

            <button
              onClick={fetchEvents}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950 text-xs uppercase font-semibold text-slate-400 tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-4 px-6">Event Type</th>
                <th className="py-4 px-6">Actor</th>
                <th className="py-4 px-6">Asset / Amount</th>
                <th className="py-4 px-6">Transaction Hash</th>
                <th className="py-4 px-6">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-4 px-6">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${getBadge(
                        ev.event_type
                      )}`}
                    >
                      {ev.event_type.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-4 px-6 font-mono text-xs text-white">
                    {formatAddress(ev.actor, 5)}
                  </td>
                  <td className="py-4 px-6">
                    {ev.amount ? (
                      <span className="font-semibold text-white">
                        {formatNumber(ev.amount)} {ev.asset_symbol || ''}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-4 px-6 font-mono text-xs text-slate-400">
                    {ev.tx_hash ? (
                      <a
                        href={`https://stellar.expert/explorer/testnet/tx/${ev.tx_hash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-cyan-400 flex items-center space-x-1"
                      >
                        <span>{formatAddress(ev.tx_hash, 6)}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-4 px-6 text-xs text-slate-400">
                    {new Date(ev.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

