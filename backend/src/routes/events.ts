import { Router, Request, Response } from 'express';
import { query } from '../db.js';

export const eventsRouter = Router();

eventsRouter.get('/', async (req: Request, res: Response) => {
  try {
    const { type, actor, limit = '50', offset = '0' } = req.query;

    let sql = `
      SELECT e.*, r.symbol as asset_symbol
      FROM protocol_events e
      LEFT JOIN reserves r ON e.asset_address = r.asset_address
      WHERE 1=1
    `;
    const params: any[] = [];

    if (type) {
      params.push(type);
      sql += ` AND e.event_type = $${params.length}`;
    }

    if (actor) {
      params.push(actor);
      sql += ` AND e.actor = $${params.length}`;
    }

    params.push(parseInt(limit as string, 10));
    sql += ` ORDER BY e.created_at DESC LIMIT $${params.length}`;

    params.push(parseInt(offset as string, 10));
    sql += ` OFFSET $${params.length}`;

    const result = await query(sql, params);

    res.json({
      success: true,
      count: result.rowCount,
      events: result.rows,
    });
  } catch (err: any) {
    console.error('Error fetching protocol events:', err);
    res.status(500).json({ error: 'Failed to fetch protocol events' });
  }
});

