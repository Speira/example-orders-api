import { createHmac, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { Pool } from 'pg';

import { runMigrations, SimulatedPaymentGateway } from '@orders/context-orders';

import { createApp } from '#api-orders/createApp';

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://orders:orders@localhost:5434/orders';
const JWT_SECRET = 'test-secret-that-is-at-least-32-bytes-long';

export interface OrderBody {
  createdAt: string;
  id: string;
  items: Array<{ productId: string; quantity: number; unitPriceCents: number }>;
  status: 'PAID' | 'PENDING';
  totalCents: number;
}

export interface RequestOptions {
  body?: unknown;
  idempotencyKey?: string;
  method?: 'GET' | 'POST';
  token?: string;
}

export interface TestResponse<T> {
  body: T;
  status: number;
}

export type TestApi = Awaited<ReturnType<typeof startTestApi>>;

interface TokenOptions {
  algorithm?: 'HS256' | 'none';
  expiresInSeconds?: number;
  secret?: string;
}

export function createToken(
  customerId: string,
  { algorithm = 'HS256', expiresInSeconds = 300, secret = JWT_SECRET }: TokenOptions = {},
): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = `${encode({ alg: algorithm, typ: 'JWT' })}.${encode({ exp: now + expiresInSeconds, iat: now, sub: customerId })}`;
  if (algorithm === 'none') return `${payload}.`;
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
}

/** Runs the app on a random port, against its own empty database. */
export async function startTestApi({ poolSize = 10 }: { poolSize?: number } = {}) {
  const databaseName = `test_${randomUUID().replaceAll('-', '')}`;
  const admin = new Pool({ connectionString: ADMIN_URL, max: 1 });
  await admin.query(`CREATE DATABASE ${databaseName}`);

  const databaseUrl = new URL(ADMIN_URL);
  databaseUrl.pathname = `/${databaseName}`;
  const pool = new Pool({ connectionString: databaseUrl.href, max: poolSize });
  // The tests' own connection, so they can look at the data when the app's pool is exhausted.
  const inspector = new Pool({ connectionString: databaseUrl.href, max: 1 });
  await runMigrations(pool);

  const gateway = new SimulatedPaymentGateway();
  const app = createApp({ jwtSecret: JWT_SECRET, paymentGateway: gateway, pool });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;

  async function request<T = { error: string }>(
    path: string,
    {
      body,
      idempotencyKey,
      method = body === undefined ? 'GET' : 'POST',
      token,
    }: RequestOptions = {},
  ): Promise<TestResponse<T>> {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      headers: {
        'content-type': 'application/json',
        ...(token !== undefined && { authorization: `Bearer ${token}` }),
        ...(idempotencyKey !== undefined && { 'idempotency-key': idempotencyKey }),
      },
      method,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('application/json') ?? false;
    return { body: (isJson ? JSON.parse(text) : text) as T, status: response.status };
  }

  async function addProduct({ priceCents = 1000, stock = 100 } = {}): Promise<string> {
    const id = randomUUID();
    await inspector.query(
      'INSERT INTO product (id, name, price_cents, stock) VALUES ($1, $2, $3, $4)',
      [id, `Product ${id}`, priceCents, stock],
    );
    return id;
  }

  async function readStock(productId: string): Promise<number | undefined> {
    const { rows } = await inspector.query<{ stock: number }>(
      'SELECT stock FROM product WHERE id = $1',
      [productId],
    );
    return rows[0]?.stock;
  }

  function placeOrder<T = OrderBody>(
    token: string,
    items: Array<{ productId: string; quantity: number }>,
    idempotencyKey: string = randomUUID(),
  ): Promise<TestResponse<T>> {
    return request<T>('/orders', { body: { items }, idempotencyKey, token });
  }

  function pay<T = { error: string }>(
    token: string,
    orderId: string,
    idempotencyKey: string = randomUUID(),
  ): Promise<TestResponse<T>> {
    return request<T>(`/orders/${orderId}/payments`, { idempotencyKey, method: 'POST', token });
  }

  async function stop(): Promise<void> {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await Promise.all([pool.end(), inspector.end()]);
    await admin.query(`DROP DATABASE ${databaseName} WITH (FORCE)`);
    await admin.end();
  }

  return { addProduct, gateway, pay, placeOrder, readStock, request, stop };
}
