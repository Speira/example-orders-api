import { describe, expect, it } from 'vitest';

import { SimulatedPaymentGateway } from '#context-orders/infrastructure/SimulatedPaymentGateway';

const REQUEST = { amountCents: 1000, idempotencyKey: 'key-1', orderId: 'order-1' };

describe('SimulatedPaymentGateway', () => {
  it('should charge once per idempotency key', async () => {
    const gateway = new SimulatedPaymentGateway();

    const first = await gateway.charge(REQUEST);
    const second = await gateway.charge(REQUEST);

    expect(second).toEqual(first);
    expect(gateway.approvedCharges).toHaveLength(1);
  });

  it('should take the money when the response is lost, then reveal it on retry', async () => {
    const gateway = new SimulatedPaymentGateway();
    gateway.nextOutcomes = ['LOST_RESPONSE'];

    await expect(gateway.charge(REQUEST)).rejects.toThrow('timed out');

    expect(gateway.approvedCharges).toHaveLength(1);
    await expect(gateway.charge(REQUEST)).resolves.toMatchObject({ status: 'APPROVED' });
    expect(gateway.approvedCharges).toHaveLength(1);
  });

  it('should not take money when the charge is declined', async () => {
    const gateway = new SimulatedPaymentGateway();
    gateway.nextOutcomes = ['DECLINED'];

    await expect(gateway.charge(REQUEST)).resolves.toEqual({ status: 'DECLINED' });
    expect(gateway.approvedCharges).toHaveLength(0);
  });
});
