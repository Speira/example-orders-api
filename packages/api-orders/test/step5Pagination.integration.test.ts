import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createToken, type OrderBody, startTestApi, type TestApi } from './helpers/startTestApi';

interface OrderPage {
  items: Array<OrderBody>;
  nextCursor: string | null;
}

let api: TestApi;
beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.stop());

async function createOrders(token: string, count: number): Promise<Array<string>> {
  // One product each, so that orders don't wait for each other and often share a timestamp.
  const productIds = await Promise.all(Array.from({ length: count }, () => api.addProduct()));
  const responses = await Promise.all(
    productIds.map((productId) => api.placeOrder(token, [{ productId, quantity: 1 }])),
  );
  return responses.map(({ body }) => body.id);
}

async function readPage(token: string, cursor: string | null, limit = 10) {
  const query = new URLSearchParams({ limit: String(limit), ...(cursor !== null && { cursor }) });
  const { body, status } = await api.request<OrderPage>(`/orders?${query.toString()}`, { token });
  expect(status).toBe(200);
  return body;
}

async function readRemaining(token: string, firstCursor: string | null, limit = 10) {
  let orders: Array<OrderBody> = [];
  let cursor = firstCursor;
  // Bounded, so a cursor that never advances fails instead of looping forever.
  for (let page = 0; cursor !== null && page < 100; page += 1) {
    const { items, nextCursor } = await readPage(token, cursor, limit);
    orders = [...orders, ...items];
    cursor = nextCursor;
  }
  expect(cursor).toBeNull();
  return orders;
}

describe('step 5: cursor pagination', () => {
  it('should return every order exactly once, newest first', async () => {
    const token = createToken(randomUUID());
    // Created together on purpose: many orders share the same millisecond, and small pages
    // make it likely that one of those groups is split across two pages.
    const ids = await createOrders(token, 100);

    const first = await readPage(token, null, 2);
    expect(first.items).toHaveLength(2);
    const orders = [...first.items, ...(await readRemaining(token, first.nextCursor, 2))];

    expect(orders.map(({ id }) => id).sort()).toEqual(ids.sort());
    const dates = orders.map(({ createdAt }) => createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('should not repeat or skip orders when new ones arrive between pages', async () => {
    const token = createToken(randomUUID());
    const ids = await createOrders(token, 25);

    const first = await readPage(token, null);
    await createOrders(token, 5);
    const orders = [...first.items, ...(await readRemaining(token, first.nextCursor))];

    expect(orders.map(({ id }) => id).sort()).toEqual(ids.sort());
  });

  it("should only list the customer's own orders", async () => {
    await createOrders(createToken(randomUUID()), 3);
    const token = createToken(randomUUID());
    const ids = await createOrders(token, 2);

    const { items, nextCursor } = await readPage(token, null);

    expect(items.map(({ id }) => id).sort()).toEqual(ids.sort());
    expect(nextCursor).toBeNull();
  });

  it('should reject an altered cursor', async () => {
    const token = createToken(randomUUID());
    await createOrders(token, 3);
    const { nextCursor } = await readPage(token, null, 1);
    expect(nextCursor).toEqual(expect.any(String));
    const cursor = nextCursor!;
    const altered = `${cursor.startsWith('A') ? 'B' : 'A'}${cursor.slice(1)}`;

    const response = await api.request(`/orders?cursor=${encodeURIComponent(altered)}`, { token });

    expect(response).toEqual({ body: { error: 'INVALID_CURSOR' }, status: 400 });
  });

  it.each(['0', '101', 'abc'])('should reject limit=%s', async (limit) => {
    const response = await api.request(`/orders?limit=${limit}`, {
      token: createToken(randomUUID()),
    });

    expect(response).toEqual({ body: { error: 'INVALID_LIMIT' }, status: 400 });
  });
});
