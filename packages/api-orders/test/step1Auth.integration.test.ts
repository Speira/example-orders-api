import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createToken, startTestApi, type TestApi } from './helpers/startTestApi';

let api: TestApi;
beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.stop());

describe('step 1: authentication', () => {
  it('should reject a request without a token', async () => {
    const response = await api.request('/orders');

    expect(response).toEqual({ body: { error: 'UNAUTHENTICATED' }, status: 401 });
  });

  it.each([
    ['signed with another secret', { secret: 'another-secret-that-is-32-bytes-long!!' }],
    ['expired', { expiresInSeconds: -120 }],
    ['unsigned (alg: none)', { algorithm: 'none' as const }],
    ['signed with another algorithm (HS512)', { algorithm: 'HS512' as const }],
    ['missing its expiry (exp)', { omittedClaim: 'exp' as const }],
    ['missing the customer id (sub)', { omittedClaim: 'sub' as const }],
  ])('should reject a token that is %s', async (_case, options) => {
    const response = await api.request('/orders', { token: createToken(randomUUID(), options) });

    expect(response).toEqual({ body: { error: 'UNAUTHENTICATED' }, status: 401 });
  });

  it.each([
    ['an empty string', ''],
    ['a number', 42],
  ])('should reject a token whose customer id (sub) is %s', async (_case, customerId) => {
    const response = await api.request('/orders', { token: createToken(customerId) });

    expect(response).toEqual({ body: { error: 'UNAUTHENTICATED' }, status: 401 });
  });

  it('should reject a valid token sent with another scheme', async () => {
    const response = await api.request('/orders', {
      scheme: 'Basic',
      token: createToken(randomUUID()),
    });

    expect(response).toEqual({ body: { error: 'UNAUTHENTICATED' }, status: 401 });
  });

  it('should accept a valid token', async () => {
    const response = await api.request('/orders', { token: createToken(randomUUID()) });

    expect(response).toEqual({ body: { items: [], nextCursor: null }, status: 200 });
  });
});
