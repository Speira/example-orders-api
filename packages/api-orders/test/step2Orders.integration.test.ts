import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createToken, type OrderBody, startTestApi, type TestApi } from './helpers/startTestApi';

let api: TestApi;
beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.stop());

describe('step 2: orders and transactions', () => {
  it('should create an order priced from the database', async () => {
    const token = createToken(randomUUID());
    const bookId = await api.addProduct({ priceCents: 1500, stock: 10 });
    const penId = await api.addProduct({ priceCents: 200, stock: 10 });

    const created = await api.placeOrder(token, [
      { productId: bookId, quantity: 2 },
      { productId: penId, quantity: 1 },
    ]);

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ status: 'PENDING', totalCents: 3200 });
    expect(created.body.items).toHaveLength(2);
    expect(created.body.items).toContainEqual({
      productId: bookId,
      quantity: 2,
      unitPriceCents: 1500,
    });
    expect(await api.readStock(bookId)).toBe(8);

    const fetched = await api.request<OrderBody>(`/orders/${created.body.id}`, { token });
    expect(fetched.status).toBe(200);
    expect(fetched.body).toMatchObject({ id: created.body.id, totalCents: 3200 });
  });

  it('should do no work for a forged token', async () => {
    const productId = await api.addProduct({ stock: 10 });
    const token = createToken(randomUUID(), { secret: 'another-secret-that-is-32-bytes-long!!' });
    const usesBefore = api.countConnectionUses();

    const response = await api.placeOrder(token, [{ productId, quantity: 1 }]);
    // The handler could still be running after the 401 was sent: give it time to show itself.
    await sleep(100);

    expect(response).toEqual({ body: { error: 'UNAUTHENTICATED' }, status: 401 });
    expect(api.countConnectionUses()).toBe(usesBefore);
    expect(await api.readStock(productId)).toBe(10);
  });

  it("should hide another customer's order", async () => {
    const productId = await api.addProduct();
    const { body } = await api.placeOrder(createToken(randomUUID()), [{ productId, quantity: 1 }]);
    expect(body.id).toEqual(expect.any(String));

    const response = await api.request(`/orders/${body.id}`, { token: createToken(randomUUID()) });

    expect(response).toEqual({ body: { error: 'ORDER_NOT_FOUND' }, status: 404 });
  });

  it.each([
    ['no items', () => ({ items: [] })],
    ['a zero quantity', (productId: string) => ({ items: [{ productId, quantity: 0 }] })],
    ['a fractional quantity', (productId: string) => ({ items: [{ productId, quantity: 1.5 }] })],
    ['an invalid product id', () => ({ items: [{ productId: 'nope', quantity: 1 }] })],
  ])('should reject a body with %s', async (_case, buildBody) => {
    const response = await api.request('/orders', {
      body: buildBody(await api.addProduct()),
      idempotencyKey: randomUUID(),
      token: createToken(randomUUID()),
    });

    expect(response).toEqual({ body: { error: 'INVALID_BODY' }, status: 400 });
  });

  it('should reject an unknown product', async () => {
    const response = await api.placeOrder(createToken(randomUUID()), [
      { productId: randomUUID(), quantity: 1 },
    ]);

    expect(response).toEqual({ body: { error: 'UNKNOWN_PRODUCT' }, status: 422 });
  });

  it('should reserve nothing when one item is out of stock', async () => {
    const availableId = await api.addProduct({ stock: 10 });
    const scarceId = await api.addProduct({ stock: 1 });

    const response = await api.placeOrder(createToken(randomUUID()), [
      { productId: availableId, quantity: 3 },
      { productId: scarceId, quantity: 2 },
    ]);

    expect(response).toEqual({ body: { error: 'INSUFFICIENT_STOCK' }, status: 409 });
    expect(await api.readStock(availableId)).toBe(10);
    expect(await api.readStock(scarceId)).toBe(1);
  });

  it('should never oversell under concurrent orders', async () => {
    const productId = await api.addProduct({ stock: 5 });

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        api.placeOrder(createToken(randomUUID()), [{ productId, quantity: 1 }]),
      ),
    );

    expect(responses.filter(({ status }) => status === 201)).toHaveLength(5);
    expect(responses.filter(({ status }) => status === 409)).toHaveLength(15);
    expect(await api.readStock(productId)).toBe(0);
  });

  it('should survive concurrent orders listing the same products in opposite order', async () => {
    const firstId = await api.addProduct({ stock: 1000 });
    const secondId = await api.addProduct({ stock: 1000 });
    const first = { productId: firstId, quantity: 1 };
    const second = { productId: secondId, quantity: 1 };

    let statuses: Array<number> = [];
    for (let round = 0; round < 10; round += 1) {
      const responses = await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          api.placeOrder(
            createToken(randomUUID()),
            index % 2 === 0 ? [first, second] : [second, first],
          ),
        ),
      );
      statuses = [...statuses, ...responses.map(({ status }) => status)];
    }

    expect(statuses.filter((status) => status !== 201)).toEqual([]);
    expect(await api.readStock(firstId)).toBe(900);
  });
});
