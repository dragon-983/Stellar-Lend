import {
  isConnected,
  isAllowed,
  setAllowed,
  requestAccess,
} from '@stellar/freighter-api';

export interface FreighterWalletState {
  installed: boolean;
  connected: boolean;
  address: string | null;
}

export async function checkFreighterInstalled(): Promise<boolean> {
  try {
    const res = await isConnected();
    return !!res;
  } catch (_e) {
    return false;
  }
}

export async function connectFreighter(): Promise<string | null> {
  try {
    const installed = await checkFreighterInstalled();
    if (!installed) {
      throw new Error('Freighter wallet extension is not detected in your browser.');
    }

    const allowed = await isAllowed();
    if (!allowed) {
      await setAllowed();
    }

    const res: any = await requestAccess();
    const address = typeof res === 'string' ? res : res?.address || null;
    return address;
  } catch (err: any) {
    console.error('Freighter connection error:', err);
    throw err;
  }
}
