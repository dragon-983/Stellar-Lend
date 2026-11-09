import React from 'react';
import { X, User, Check, Wallet, ExternalLink, ShieldCheck } from 'lucide-react';
import { PersonaProfile } from '../lib/api.js';
import { formatAddress } from '../lib/formatters.js';

interface PersonaModalProps {
  isOpen: boolean;
  onClose: () => void;
  profiles: Record<string, PersonaProfile>;
  activePersona: PersonaProfile | null;
  onSelectPersona: (profile: PersonaProfile) => void;
  onConnectFreighter: () => Promise<void>;
}

export const PersonaModal: React.FC<PersonaModalProps> = ({
  isOpen,
  onClose,
  profiles,
  activePersona,
  onSelectPersona,
  onConnectFreighter,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-lg">Switch Sandbox Persona or Wallet</h3>
              <p className="text-xs text-slate-400">
                Instantly switch roles to test lending, borrowing, and liquidations locally.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Persona List */}
        <div className="p-6 space-y-3">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            Multi-Party Sandbox Personas
          </div>

          {Object.entries(profiles).map(([key, profile]) => {
            const isSelected = activePersona?.role === profile.role;
            return (
              <div
                key={key}
                onClick={() => {
                  onSelectPersona(profile);
                  onClose();
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                  isSelected
                    ? 'bg-cyan-500/10 border-cyan-500/40 shadow-sm'
                    : 'bg-slate-950 border-slate-800/80 hover:border-slate-700 hover:bg-slate-850'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-sm text-white">{profile.name}</span>
                    {isSelected && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 leading-snug">
                    {profile.description}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 pt-0.5">
                    {formatAddress(profile.wallet, 8)}
                  </div>
                </div>

                <div className="shrink-0 ml-3">
                  <div
                    className={`h-6 w-6 rounded-full border flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500 text-white'
                        : 'border-slate-700 bg-slate-900 text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Freighter Wallet Connect Option */}
          <div className="pt-3 border-t border-slate-800">
            <button
              onClick={async () => {
                await onConnectFreighter();
                onClose();
              }}
              className="w-full p-4 rounded-2xl bg-gradient-to-r from-slate-800 to-slate-850 hover:from-slate-700 hover:to-slate-800 border border-slate-700 text-white font-bold text-xs flex items-center justify-center space-x-2 cursor-pointer transition-all shadow-sm"
            >
              <Wallet className="h-4 w-4 text-cyan-400" />
              <span>Connect Browser Freighter Extension</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

