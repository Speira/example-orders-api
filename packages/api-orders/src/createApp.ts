import express, { type Express } from 'express';
import type { Pool } from 'pg';

import type { PaymentGateway } from '@orders/context-orders';

import { withAuth } from './lib/jose';

export interface AppDependencies {
  /** HS256 secret used to verify access tokens. */
  jwtSecret: string;
  paymentGateway: PaymentGateway;
  pool: Pool;
}

/** Builds the HTTP app. The tests only use this function, so keep its signature. */
export function createApp({ jwtSecret }: AppDependencies): Express {
  const app = express();
  app.use(express.json());

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  // Your routes go here: see documentation/briefs/1a-orders-and-payments.md
  app.get(
    '/orders',
    withAuth((_req, res) => {
      res.status(200).json({ items: [], nextCursor: null });
    }, jwtSecret),
  );

  return app;
}
