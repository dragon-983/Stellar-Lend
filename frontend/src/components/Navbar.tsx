import React from 'react';
import {
  ShieldCheck,
  TrendingUp,
  PieChart,
  Layers,
  Flame,
  FileText,
  Sliders,
  Wallet,
  ExternalLink,
} from 'lucide-react';
import { formatAddress } from '../lib/formatters.js';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  activePersona: any;
  onOpenPersonaModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  activePersona,
  onOpenPersonaModal,
}) => {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: TrendingUp },
    { id: 'markets', label: 'Markets', icon: Layers },
    { id: 'portfolio', label: 'My Portfolio', icon: PieChart },
    { id: 'collateral', label: 'Collateral', icon: Sliders },
    { id: 'liquidations', label: 'Liquidations', icon: Flame },
    { id: 'analytics', label: 'Analytics & Risk', icon: ShieldCheck },
    { id: 'events', label: 'Audit Trail', icon: FileText },
  ];

  return (
    <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('dashboard')}>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <ShieldCheck className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-xl tracking-tight text-white">STELLAR</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                  LEND
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium tracking-wide uppercase">
                Decentralized Soroban Protocol
              </p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center space-x-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-slate-800 text-cyan-400 shadow-sm border border-slate-700/60'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Action: Persona / Wallet Switcher */}
          <div className="flex items-center space-x-3">
            <button
              onClick={onOpenPersonaModal}
              className="flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-sm font-medium text-slate-200 transition-all shadow-sm group"
            >
              <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <Wallet className="h-4 w-4 text-cyan-400 group-hover:scale-110 transition-transform" />
              <div className="text-left">
                <div className="text-xs font-semibold leading-none text-white">
                  {activePersona ? activePersona.name.split(' ')[0] : 'Connect Wallet'}
                </div>
                <div className="text-[10px] font-mono text-slate-400 leading-tight">
                  {activePersona ? formatAddress(activePersona.wallet) : 'Sandbox / Freighter'}
                </div>
              </div>
            </button>

            <a
              href="https://stellar.expert/explorer/testnet"
              target="_blank"
              rel="noreferrer"
              className="hidden lg:flex items-center space-x-1 text-xs text-slate-400 hover:text-cyan-400 transition-colors p-2"
              title="View on Stellar Expert"
            >
              <span>Testnet</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </header>
  );
};

