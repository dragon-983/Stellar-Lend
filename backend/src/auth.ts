import { Request, Response, NextFunction } from 'express';

export interface AuthUser {
  wallet: string;
  role: 'alice' | 'bob' | 'dave' | 'charlie' | 'admin' | 'user';
  name: string;
  description: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const DEMO_PROFILES: Record<string, AuthUser> = {
  alice: {
    wallet: 'GAALICE111111111111111111111111111111111111111111111111111',
    role: 'alice',
    name: 'Alice (Liquidity Provider)',
    description: 'Supplies USDC to earn lending yield from protocol borrowers',
  },
  bob: {
    wallet: 'GABOB2222222222222222222222222222222222222222222222222222',
    role: 'bob',
    name: 'Bob (Healthy Borrower)',
    description: 'Deposited 100k XLM collateral and borrowed 5k USDC (Health Factor 1.88)',
  },
  dave: {
    wallet: 'GADAVE444444444444444444444444444444444444444444444444444',
    role: 'dave',
    name: 'Dave (At-Risk Borrower)',
    description: 'Deposited 40k XLM collateral with high debt (Health Factor 0.94 - Liquidatable!)',
  },
  charlie: {
    wallet: 'GACHARLIE333333333333333333333333333333333333333333333333',
    role: 'charlie',
    name: 'Charlie (Liquidator Node)',
    description: 'Monitors at-risk positions and liquidates debt to earn 5-8% liquidation bonus',
  },
  admin: {
    wallet: 'GAADMIN999999999999999999999999999999999999999999999999999',
    role: 'admin',
    name: 'Protocol Governance Admin',
    description: 'Manages risk parameters, price oracle feeds, and emergency controls',
  },
};

export function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  const demoRole = req.headers['x-demo-role'] as string | undefined;
  const headerWallet = req.headers['x-wallet-address'] as string | undefined;

  if (demoRole && DEMO_PROFILES[demoRole]) {
    req.user = DEMO_PROFILES[demoRole];
    return next();
  }

  if (headerWallet) {
    req.user = {
      wallet: headerWallet,
      role: 'user',
      name: `Stellar User (${headerWallet.slice(0, 4)}...${headerWallet.slice(-4)})`,
      description: 'Connected via Stellar Wallet',
    };
    return next();
  }

  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user || !req.user.wallet) {
    return res.status(401).json({
      error: 'Authentication required. Please connect your Stellar wallet or select a sandbox persona.',
    });
  }
  next();
}

