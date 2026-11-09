import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar.js';
import { LandingHero } from './components/LandingHero.js';
import { DashboardView } from './components/DashboardView.js';
import { MarketsView } from './components/MarketsView.js';
import { PortfolioView } from './components/PortfolioView.js';
import { CollateralView } from './components/CollateralView.js';
import { LiquidationView } from './components/LiquidationView.js';
import { ActivityView } from './components/ActivityView.js';
import { AnalyticsView } from './components/AnalyticsView.js';
import { ActionModal } from './components/ActionModal.js';
import { PersonaModal } from './components/PersonaModal.js';
import {
  getMarkets,
  getDemoProfiles,
  getUserPositions,
  supplyAsset,
  withdrawAsset,
  depositCollateral,
  withdrawCollateral,
  borrowAsset,
  repayAsset,
  Market,
  ProtocolStats,
  UserAccountMetrics,
  UserPosition,
  PersonaProfile,
} from './lib/api.js';
import { connectFreighter } from './lib/stellar.js';
import { ShieldCheck, Heart } from 'lucide-react';

export function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [stats, setStats] = useState<ProtocolStats | null>(null);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [profiles, setProfiles] = useState<Record<string, PersonaProfile>>({});
  const [activePersona, setActivePersona] = useState<PersonaProfile | null>(null);

  const [account, setAccount] = useState<UserAccountMetrics | null>(null);
  const [positions, setPositions] = useState<UserPosition[]>([]);

  // Action Modal State
  const [actionModal, setActionModal] = useState<{
    isOpen: boolean;
    type: 'supply' | 'withdraw' | 'deposit_col' | 'withdraw_col' | 'borrow' | 'repay';
    market: Market | null;
  }>({
    isOpen: false,
    type: 'supply',
    market: null,
  });

  // Persona Modal State
  const [personaModalOpen, setPersonaModalOpen] = useState(false);

  // Load Markets and Profiles
  const loadData = async () => {
    try {
      const [marketRes, profileRes] = await Promise.all([
        getMarkets(),
        getDemoProfiles(),
      ]);

      setStats(marketRes.protocolStats);
      setMarkets(marketRes.markets);
      setProfiles(profileRes);

      // Default to Alice if no persona selected
      if (!activePersona && profileRes.alice) {
        setActivePersona(profileRes.alice);
      }
    } catch (err) {
      console.error('Error loading initial data:', err);
    }
  };

  // Load User Positions
  const loadUserPositions = async () => {
    if (!activePersona) return;
    try {
      const data = await getUserPositions(
        activePersona.wallet,
        activePersona.role
      );
      setAccount(data.account);
      setPositions(data.positions);
    } catch (err) {
      console.error('Error loading user positions:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadUserPositions();
  }, [activePersona]);

  // Modal Submit Dispatcher
  const handleActionSubmit = async (type: string, asset: string, amount: number) => {
    const roleOrWallet = activePersona ? activePersona.role || activePersona.wallet : 'alice';

    switch (type) {
      case 'supply':
        await supplyAsset(asset, amount, roleOrWallet);
        break;
      case 'withdraw':
        await withdrawAsset(asset, amount, roleOrWallet);
        break;
      case 'deposit_col':
        await depositCollateral(asset, amount, roleOrWallet);
        break;
      case 'withdraw_col':
        await withdrawCollateral(asset, amount, roleOrWallet);
        break;
      case 'borrow':
        await borrowAsset(asset, amount, roleOrWallet);
        break;
      case 'repay':
        await repayAsset(asset, amount, roleOrWallet);
        break;
    }

    // Refresh state
    await Promise.all([loadData(), loadUserPositions()]);
  };

  const handleConnectFreighter = async () => {
    try {
      const address = await connectFreighter();
      if (address) {
        setActivePersona({
          wallet: address,
          role: 'user',
          name: 'Freighter Wallet',
          description: 'Connected via Freighter browser extension',
        });
      }
    } catch (err: any) {
      alert(err.message || 'Failed to connect Freighter wallet');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activePersona={activePersona}
        onOpenPersonaModal={() => setPersonaModalOpen(true)}
      />

      <main className="flex-1 pb-16">
        {activeTab === 'dashboard' && (
          <>
            <LandingHero
              stats={stats}
              onEnterApp={() => setActiveTab('markets')}
              onExploreMarkets={() => setActiveTab('markets')}
            />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
              <DashboardView
                stats={stats}
                markets={markets}
                onOpenActionModal={(type, market) =>
                  setActionModal({ isOpen: true, type, market })
                }
              />
            </div>
          </>
        )}

        {activeTab === 'markets' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
            <MarketsView
              markets={markets}
              onOpenActionModal={(type, market) =>
                setActionModal({ isOpen: true, type, market })
              }
            />
          </div>
        )}

        {activeTab === 'portfolio' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
            <PortfolioView
              account={account}
              positions={positions}
              markets={markets}
              onOpenActionModal={(type, market) =>
                setActionModal({ isOpen: true, type, market })
              }
            />
          </div>
        )}

        {activeTab === 'collateral' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
            <CollateralView
              account={account}
              positions={positions}
              markets={markets}
              onOpenActionModal={(type, market) =>
                setActionModal({ isOpen: true, type, market })
              }
            />
          </div>
        )}

        {activeTab === 'liquidations' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
            <LiquidationView
              markets={markets}
              activePersona={activePersona}
              onRefresh={() => {
                loadData();
                loadUserPositions();
              }}
            />
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
            <AnalyticsView />
          </div>
        )}

        {activeTab === 'events' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
            <ActivityView />
          </div>
        )}
      </main>

      {/* Action Modal */}
      <ActionModal
        isOpen={actionModal.isOpen}
        onClose={() => setActionModal({ ...actionModal, isOpen: false })}
        type={actionModal.type}
        market={actionModal.market}
        account={account}
        activePersona={activePersona}
        onSubmit={handleActionSubmit}
      />

      {/* Persona Modal */}
      <PersonaModal
        isOpen={personaModalOpen}
        onClose={() => setPersonaModalOpen(false)}
        profiles={profiles}
        activePersona={activePersona}
        onSelectPersona={(p) => setActivePersona(p)}
        onConnectFreighter={handleConnectFreighter}
      />

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-slate-950 py-8 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            <span className="font-semibold text-slate-300">Stellar Lend Protocol</span>
            <span>&bull;</span>
            <span>Soroban SDK v22.0.11</span>
            <span>&bull;</span>
            <span>Stellar Testnet</span>
          </div>

          <div className="text-slate-500">
            Non-custodial financial infrastructure. Open-source & verifiable.
          </div>
        </div>
      </footer>
    </div>
  );
}

