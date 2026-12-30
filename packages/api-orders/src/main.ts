import { Pool } from 'pg';

import { runMigrations, SimulatedPaymentGateway } from '@orders/context-orders';

import { createApp } from '#api-orders/createApp';

const PORT = Number(process.env.PORT ?? 3100);
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://orders:orders@localhost:5434/orders';

const pool = new Pool({ connectionString: DATABASE_URL });
await runMigrations(pool);

const app = createApp({
  jwtSecret: process.env.JWT_SECRET ?? 'local-development-only-secret-32-bytes',
  paymentGateway: new SimulatedPaymentGateway(),
  pool,
});

app.listen(PORT, '127.0.0.1', () => {
  console.warn(`orders-api listening on http://127.0.0.1:${PORT}`);
});
