import express, { Express } from 'express';
import cors from 'cors';
import { authMiddleware } from './auth.js';
import { healthRouter } from './routes/health.js';
import { marketsRouter } from './routes/markets.js';
import { positionsRouter } from './routes/positions.js';
import { liquidationsRouter } from './routes/liquidations.js';
import { eventsRouter } from './routes/events.js';

export const app: Express = express();

app.use(cors());
app.use(express.json());
app.use(authMiddleware);

// API Routes
app.use('/api', healthRouter);
app.use('/api/markets', marketsRouter);
app.use('/api/positions', positionsRouter);
app.use('/api/liquidations', liquidationsRouter);
app.use('/api/events', eventsRouter);

// 404 Handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

