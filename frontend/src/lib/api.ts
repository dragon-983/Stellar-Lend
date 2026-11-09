export interface Market {
  asset_address: string;
  symbol: string;
  name: string;
  decimals: number;
  reserve_factor: number;
  base_rate: number;
  optimal_util: number;
  slope1: number;
  slope2: number;
  ltv: number;
  liq_threshold: number;
  liq_bonus: number;
  supply_cap: string;
  borrow_cap: string;
  total_supplied: string;
  total_borrowed: string;
  borrow_index: string;
  oracle_price_usd: string;
  is_active: boolean;
  is_frozen: boolean;
  suppliedUsd: number;
  borrowedUsd: number;
  rates: {
    utilization: number;
    borrowApy: number;
    supplyApy: number;
    availableLiquidity: number;
  };
}

export interface ProtocolStats {
  totalValueLockedUsd: number;
  totalBorrowedUsd: number;
  availableLiquidityUsd: number;
  protocolUtilization: number;
  activeMarketsCount: number;
}

export interface UserAccountMetrics {
  totalCollateralUsd: number;
  totalDebtUsd: number;
  borrowingPowerUsd: number;
  availableBorrowUsd: number;
  liquidationThresholdUsd: number;
  healthFactor: number;
}

export interface UserPosition {
  asset_address: string;
  symbol: string;
  name: string;
  decimals: number;
  oracle_price_usd: number;
  collateral_amount: number;
  collateral_usd: number;
  supply_shares: number;
  supplied_amount: number;
  supplied_usd: number;
  debt_amount: number;
  debt_usd: number;
}

export interface PersonaProfile {
  wallet: string;
  role: string;
  name: string;
  description: string;
}

const API_BASE = '/api';

export async function getHealth() {
  const res = await fetch(`${API_BASE}/health`);
  return res.json();
}

export async function getDemoProfiles(): Promise<Record<string, PersonaProfile>> {
  const res = await fetch(`${API_BASE}/auth/demo-profiles`);
  const data = await res.json();
  return data.profiles;
}

export async function getMarkets(): Promise<{
  protocolStats: ProtocolStats;
  markets: Market[];
}> {
  const res = await fetch(`${API_BASE}/markets`);
  const data = await res.json();
  return {
    protocolStats: data.protocolStats,
    markets: data.markets,
  };
}

export async function getMarketDetail(asset: string) {
  const res = await fetch(`${API_BASE}/markets/${asset}`);
  const data = await res.json();
  return data.market;
}

export async function getUserPositions(
  address: string,
  demoRole?: string
): Promise<{
  account: UserAccountMetrics;
  positions: UserPosition[];
}> {
  const headers: Record<string, string> = {};
  if (demoRole) headers['x-demo-role'] = demoRole;
  else headers['x-wallet-address'] = address;

  const res = await fetch(`${API_BASE}/positions/${address}`, { headers });
  const data = await res.json();
  return {
    account: data.account,
    positions: data.positions,
  };
}

export async function supplyAsset(asset: string, amount: number, roleOrAddress: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (roleOrAddress.startsWith('G')) headers['x-wallet-address'] = roleOrAddress;
  else headers['x-demo-role'] = roleOrAddress;

  const res = await fetch(`${API_BASE}/positions/supply`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ asset, amount }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to supply asset');
  return data;
}

export async function withdrawAsset(asset: string, amount: number, roleOrAddress: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (roleOrAddress.startsWith('G')) headers['x-wallet-address'] = roleOrAddress;
  else headers['x-demo-role'] = roleOrAddress;

  const res = await fetch(`${API_BASE}/positions/withdraw`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ asset, amount }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to withdraw asset');
  return data;
}

export async function depositCollateral(asset: string, amount: number, roleOrAddress: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (roleOrAddress.startsWith('G')) headers['x-wallet-address'] = roleOrAddress;
  else headers['x-demo-role'] = roleOrAddress;

  const res = await fetch(`${API_BASE}/positions/collateral/deposit`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ asset, amount }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to deposit collateral');
  return data;
}

export async function withdrawCollateral(asset: string, amount: number, roleOrAddress: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (roleOrAddress.startsWith('G')) headers['x-wallet-address'] = roleOrAddress;
  else headers['x-demo-role'] = roleOrAddress;

  const res = await fetch(`${API_BASE}/positions/collateral/withdraw`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ asset, amount }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to withdraw collateral');
  return data;
}

export async function borrowAsset(asset: string, amount: number, roleOrAddress: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (roleOrAddress.startsWith('G')) headers['x-wallet-address'] = roleOrAddress;
  else headers['x-demo-role'] = roleOrAddress;

  const res = await fetch(`${API_BASE}/positions/borrow`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ asset, amount }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to borrow asset');
  return data;
}

export async function repayAsset(
  asset: string,
  amount: number,
  roleOrAddress: string,
  borrower?: string
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (roleOrAddress.startsWith('G')) headers['x-wallet-address'] = roleOrAddress;
  else headers['x-demo-role'] = roleOrAddress;

  const res = await fetch(`${API_BASE}/positions/repay`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ asset, amount, borrower }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to repay debt');
  return data;
}

export async function getAtRiskPositions() {
  const res = await fetch(`${API_BASE}/liquidations/at-risk`);
  return res.json();
}

export async function executeLiquidation(
  params: {
    borrower: string;
    collateral_asset: string;
    debt_asset: string;
    debt_to_cover: number;
  },
  roleOrAddress: string
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (roleOrAddress.startsWith('G')) headers['x-wallet-address'] = roleOrAddress;
  else headers['x-demo-role'] = roleOrAddress;

  const res = await fetch(`${API_BASE}/liquidations/execute`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to execute liquidation');
  return data;
}

export async function getProtocolEvents(params?: { type?: string; actor?: string }) {
  const query = new URLSearchParams(params as any).toString();
  const res = await fetch(`${API_BASE}/events?${query}`);
  return res.json();
}

