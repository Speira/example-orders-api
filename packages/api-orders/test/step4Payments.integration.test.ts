import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createToken, type OrderBody, startTestApi, type TestApi } from './helpers/startTestApi';

let api: TestApi;
let orderId: string;
let token: string;

beforeAll(async () => {
  api = await startTestApi({ poolSize: 2 });
});
beforeEach(async () => {
  api.gateway.latencyMs = 0;
  api.gateway.nextOutcomes = [];
  token = createToken(randomUUID());
  orderId = await createOrder();
});

afterAll(() => api.stop());

async function createOrder(): Promise<string> {
  const productId = await api.addProduct({ priceCents: 2500 });
  const { body, status } = await api.placeOrder(token, [{ productId, quantity: 1 }]);
  expect(status).toBe(201);
  return body.id;
}

function getCharges(id: string) {
  return api.gateway.approvedCharges.filter((charge) => charge.orderId === id);
}

async function readStatus(id: string) {
  const { body } = await api.request<OrderBody>(`/orders/${id}`, { token });
  return body.status;
}

describe('step 4: payments', () => {
  it('should charge the order total and mark the order as paid', async () => {
    const response = await api.pay(token, orderId);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ amountCents: 2500, orderId, status: 'APPROVED' });
    expect(getCharges(orderId)).toHaveLength(1);
    expect(getCharges(orderId)[0]?.amountCents).toBe(2500);
    expect(await readStatus(orderId)).toBe('PAID');
  });

  it("should hide another customer's order", async () => {
    const response = await api.pay(createToken(randomUUID()), orderId);

    expect(response).toEqual({ body: { error: 'ORDER_NOT_FOUND' }, status: 404 });
    expect(getCharges(orderId)).toHaveLength(0);
  });

  it('should allow another attempt after a declined payment', async () => {
    api.gateway.nextOutcomes = ['DECLINED'];

    const declined = await api.pay(token, orderId);
    expect(declined).toEqual({ body: { error: 'PAYMENT_DECLINED' }, status: 402 });
    expect(await readStatus(orderId)).toBe('PENDING');

    expect((await api.pay(token, orderId)).status).toBe(201);
    expect(await readStatus(orderId)).toBe('PAID');
  });

  it('should replay the original response for a repeated key', async () => {
    const key = randomUUID();

    const first = await api.pay(token, orderId, key);
    const second = await api.pay(token, orderId, key);

    expect(first.status).toBe(201);
    expect(second).toEqual(first);
    expect(getCharges(orderId)).toHaveLength(1);
  });

  it('should refuse to pay a paid order again', async () => {
    await api.pay(token, orderId);

    const response = await api.pay(token, orderId);

    expect(response).toEqual({ body: { error: 'ORDER_ALREADY_PAID' }, status: 409 });
    expect(getCharges(orderId)).toHaveLength(1);
  });

  it('should charge once when ten different payment requests race', async () => {
    api.gateway.latencyMs = 50;

    const responses = await Promise.all(Array.from({ length: 10 }, () => api.pay(token, orderId)));

    expect(getCharges(orderId)).toHaveLength(1);
    expect(responses.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(responses.filter(({ status }) => status === 409)).toHaveLength(9);
  });

  it('should recover with the same key when the gateway response was lost', async () => {
    const key = randomUUID();
    api.gateway.nextOutcomes = ['LOST_RESPONSE'];

    const lost = await api.pay(token, orderId, key);
    expect(lost).toEqual({ body: { error: 'PAYMENT_OUTCOME_UNKNOWN' }, status: 503 });
    expect(await readStatus(orderId)).toBe('PENDING');

    const retried = await api.pay(token, orderId, key);
    expect(retried.status).toBe(201);
    expect(await readStatus(orderId)).toBe('PAID');
    expect(getCharges(orderId)).toHaveLength(1);
  });

  it('should not charge again with a new key while an outcome is unknown', async () => {
    api.gateway.nextOutcomes = ['LOST_RESPONSE'];
    await api.pay(token, orderId);

    const response = await api.pay(token, orderId);

    expect(response).toEqual({ body: { error: 'PAYMENT_IN_PROGRESS' }, status: 409 });
    expect(getCharges(orderId)).toHaveLength(1);
  });

  it('should keep serving other requests while the gateway is slow', async () => {
    const otherOrderId = await createOrder();
    api.gateway.latencyMs = 1500;

    // The app only has two database connections.
    let hasSettled = false;
    const payments = Promise.all([api.pay(token, orderId), api.pay(token, otherOrderId)]).finally(
      () => {
        hasSettled = true;
      },
    );
    await expect.poll(() => getCharges(orderId).length + getCharges(otherOrderId).length).toBe(2);
    const listed = await api.request('/orders', { token });

    expect(listed.status).toBe(200);
    expect(hasSettled).toBe(false);
    expect((await payments).map(({ status }) => status)).toEqual([201, 201]);
  });
});
