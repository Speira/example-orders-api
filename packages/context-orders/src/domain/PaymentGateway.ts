export interface ChargeRequest {
  amountCents: number;
  /** The gateway charges at most once per key, and answers a repeated key with the first result. */
  idempotencyKey: string;
  orderId: string;
}

export type ChargeResult = { reference: string; status: 'APPROVED' } | { status: 'DECLINED' };

/** Port to the external payment provider. */
export interface PaymentGateway {
  /**
   * Rejects when no answer came back (timeout, dropped connection). The card may or may not have
   * been charged: the caller cannot know.
   */
  charge: (request: ChargeRequest) => Promise<ChargeResult>;
}
