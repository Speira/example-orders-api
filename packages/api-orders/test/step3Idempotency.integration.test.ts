import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createToken, startTestApi, type TestApi } from './helpers/startTestApi';

let api: TestApi;
beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.stop());

describe('step 3: idempotent order creation', () => {
  it('should require an idempotency key', async () => {
    const productId = await api.addProduct();

    const response = await api.request('/orders', {
      body: { items: [{ productId, quantity: 1 }] },
      token: createToken(randomUUID()),
    });

    expect(response).toEqual({ body: { error: 'IDEMPOTENCY_KEY_REQUIRED' }, status: 400 });
  });

  it('should answer a repeated request with the original response', async () => {
    const token = createToken(randomUUID());
    const productId = await api.addProduct({ stock: 10 });
    const key = randomUUID();

    const first = await api.placeOrder(token, [{ productId, quantity: 1 }], key);
    const second = await api.placeOrder(token, [{ productId, quantity: 1 }], key);

    expect(first.status).toBe(201);
    expect(second).toEqual(first);
    expect(await api.readStock(productId)).toBe(9);
  });

  it('should create one order when the same request arrives ten times at once', async () => {
    const token = createToken(randomUUID());
    const productId = await api.addProduct({ stock: 100 });
    const key = randomUUID();

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => api.placeOrder(token, [{ productId, quantity: 1 }], key)),
    );

    // A duplicate may wait for the first result (201) or be told to come back later (409).
    const created = responses.filter(({ status }) => status === 201);
    const refused = responses.filter(({ status }) => status !== 201);
    expect(created.length).toBeGreaterThan(0);
    expect(new Set(created.map(({ body }) => body.id)).size).toBe(1);
    for (const response of refused) {
      expect(response).toEqual({ body: { error: 'REQUEST_IN_PROGRESS' }, status: 409 });
    }
    expect(await api.readStock(productId)).toBe(99);
  });

  it('should reject a key reused with a different body', async () => {
    const token = createToken(randomUUID());
    const productId = await api.addProduct({ stock: 10 });
    const key = randomUUID();
    await api.placeOrder(token, [{ productId, quantity: 1 }], key);

    const response = await api.placeOrder(token, [{ productId, quantity: 2 }], key);

    expect(response).toEqual({ body: { error: 'IDEMPOTENCY_KEY_REUSED' }, status: 422 });
    expect(await api.readStock(productId)).toBe(9);
  });

  it('should keep the keys of two customers apart', async () => {
    const productId = await api.addProduct({ stock: 10 });
    const key = randomUUID();
    const items = [{ productId, quantity: 1 }];

    const first = await api.placeOrder(createToken(randomUUID()), items, key);
    const second = await api.placeOrder(createToken(randomUUID()), items, key);

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body.id).not.toBe(first.body.id);
  });
});
