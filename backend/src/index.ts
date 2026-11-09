import { app } from './app.js';
import { config } from './config.js';
import { indexer } from './indexer.js';

const server = app.listen(config.port, () => {
  console.log(`=======================================================`);
  console.log(`🚀 Stellar Lend Backend API running on port ${config.port}`);
  console.log(`📡 Network: ${config.stellar.network}`);
  console.log(`🔗 Health Check: http://localhost:${config.port}/api/health`);
  console.log(`=======================================================`);

  // Start background event indexer
  indexer.start().catch((err) => {
    console.error('Failed to start indexer:', err);
  });
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  indexer.stop();
  server.close(() => {
    console.log('HTTP server closed');
  });
});

