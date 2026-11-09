import { config } from './config.js';
import { query } from './db.js';
import { sorobanServer } from './stellar.js';

export class StellarLendIndexer {
  private isRunning: boolean = false;
  private pollIntervalMs: number = 10000;
  private lastLedger: number = 0;

  constructor() {}

  public async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('[Indexer] Stellar Lend Event Indexer started');
    this.poll();
  }

  public stop() {
    this.isRunning = false;
    console.log('[Indexer] Stellar Lend Event Indexer stopped');
  }

  private async poll() {
    if (!this.isRunning) return;

    try {
      await this.syncEvents();
    } catch (err: any) {
      console.warn('[Indexer] Polling error (will retry):', err.message);
    }

    if (this.isRunning) {
      setTimeout(() => this.poll(), this.pollIntervalMs);
    }
  }

  public async syncEvents() {
    try {
      // Query Soroban RPC getEvents for contract events
      if (config.stellar.lendingPoolContractId.startsWith('C')) {
        const events = await sorobanServer.getEvents({
          filters: [
            {
              type: 'contract',
              contractIds: [config.stellar.lendingPoolContractId],
            },
          ],
          limit: 20,
        });

        if (events && events.events) {
          for (const ev of events.events) {
            await this.processEvent(ev);
          }
        }
      }
    } catch (_err) {
      // In development or when testnet RPC is unavailable, indexer logs gracefully
    }
  }

  private async processEvent(ev: any) {
    const txHash = ev.txHash || `0x${Date.now()}`;
    const ledger = ev.ledger || 0;

    // Idempotent insertion
    const existsRes = await query(`SELECT id FROM protocol_events WHERE tx_hash = $1`, [txHash]);
    if (existsRes.rowCount && existsRes.rowCount > 0) {
      return; // Already processed
    }

    await query(
      `
      INSERT INTO protocol_events (tx_hash, ledger_sequence, event_type, actor, details)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT DO NOTHING
    `,
      [txHash, ledger, 'soroban_event', ev.contractId || 'LEND', JSON.stringify(ev)]
    );
  }
}

export const indexer = new StellarLendIndexer();

