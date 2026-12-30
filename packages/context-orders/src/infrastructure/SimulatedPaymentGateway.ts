import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import type {
  ChargeRequest,
  ChargeResult,
  PaymentGateway,
} from '#context-orders/domain/PaymentGateway';

/** What happens to the next new charge. `LOST_RESPONSE` charges the card, then fails to answer. */
export type GatewayOutcome = 'APPROVED' | 'DECLINED' | 'LOST_RESPONSE';

/** In-memory payment provider with failures you can trigger. Used by the tests and by `pnpm dev`. */
export class SimulatedPaymentGateway implements PaymentGateway {
  latencyMs = 0;
  /** Outcomes for the next new charges, in order. Charges are approved once it is empty. */
  nextOutcomes: Array<GatewayOutcome> = [];

  /** Every charge that took money. */
  readonly approvedCharges: Array<ChargeRequest> = [];
  private readonly resultByKey = new Map<string, ChargeResult>();

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    const known = this.resultByKey.get(request.idempotencyKey);
    if (known) {
      await sleep(this.latencyMs);
      return known;
    }

    const outcome = this.nextOutcomes.shift() ?? 'APPROVED';
    const result: ChargeResult =
      outcome === 'DECLINED'
        ? { status: 'DECLINED' }
        : { reference: randomUUID(), status: 'APPROVED' };
    this.resultByKey.set(request.idempotencyKey, result);
    if (result.status === 'APPROVED') this.approvedCharges.push(request);

    await sleep(this.latencyMs);
    if (outcome === 'LOST_RESPONSE') throw new Error('Payment gateway timed out');
    return result;
  }
}
