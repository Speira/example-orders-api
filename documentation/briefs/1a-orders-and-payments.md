# 1a. Orders and payments

**You will practise:** transactions, row locks, idempotency keys, token checks and cursor pagination.

**Rules of the game**

- You write the code in `packages/*/src` and the new migrations. Keep the signature of `createApp` and the `product` columns.
- Don't change the tests. If one looks wrong, raise it in review.
- Do the steps in order; each has its own test file.

## API contract

Every route except `/health` needs `Authorization: Bearer <JWT>` (HS256). The `sub` claim is the customer id, a UUID string: a token where it is missing, empty or not a string gets `401 UNAUTHENTICATED`. Errors are always `{ "error": "CODE" }`.

**`POST /orders`** with an `Idempotency-Key` header

- Body: `{ "items": [{ "productId": "uuid", "quantity": 2 }] }`
- `201`: `{ id, status: "PENDING", totalCents, createdAt, items: [{ productId, quantity, unitPriceCents }] }`
- `400`: `INVALID_BODY`, `IDEMPOTENCY_KEY_REQUIRED`
- `409`: `INSUFFICIENT_STOCK`, `REQUEST_IN_PROGRESS`
- `422`: `UNKNOWN_PRODUCT`, `IDEMPOTENCY_KEY_REUSED`

**`GET /orders/:id`**

- `200`: the order. `404 ORDER_NOT_FOUND`, also for another customer's order.

**`GET /orders?limit=20&cursor=…`**, newest first

- `200`: `{ items, nextCursor }`, where `nextCursor` is `null` on the last page
- `400`: `INVALID_LIMIT` (allowed: 1 to 100), `INVALID_CURSOR`

**`POST /orders/:id/payments`** with an `Idempotency-Key` header, no body

- `201`: `{ id, orderId, amountCents, status: "APPROVED" }`, and the order becomes `PAID`
- `400`: `IDEMPOTENCY_KEY_REQUIRED`
- `402`: `PAYMENT_DECLINED`. The order stays `PENDING` and can be paid with a new key.
- `404`: `ORDER_NOT_FOUND`
- `409`: `ORDER_ALREADY_PAID`, `PAYMENT_IN_PROGRESS`
- `503`: `PAYMENT_OUTCOME_UNKNOWN`, when the gateway did not answer. Retrying with the same key must settle it.

## Steps

1. **Authentication:** `pnpm test:integration step1`. A JWT library such as `jose` is fine. `GET /orders` can return an empty page for now.
2. **Orders and transactions:** `step2`. Design the order tables first.
3. **Idempotency:** `step3`. Ten identical requests at once must create one order.
4. **Payments:** `step4`. The gateway can be slow, decline, or charge the card and never answer.
5. **Pagination:** `step5`. Many orders share the same timestamp.

To add a dependency, put its version in the `catalog` of `pnpm-workspace.yaml`, then use `"catalog:"` in the package.

## Hints

Open one only after trying for a while.

<details><summary>Step 2: overselling</summary>

Two transactions can both read `stock = 1`. What makes the second one wait, or makes its update match no row?
</details>

<details><summary>Step 2: deadlocks</summary>

A deadlock needs two transactions taking the same locks in different orders. Who decides the order in your code?
</details>

<details><summary>Step 3: simultaneous duplicates</summary>

"Check whether the key exists, then insert it" has a gap between the two. Which database feature closes it? What should be in the same transaction as the key?
</details>

<details><summary>Step 4: the slow gateway</summary>

If a transaction stays open during the gateway call, it holds a connection. What must be saved before the call so that another request, or a restarted server, knows a payment has started?
</details>

<details><summary>Step 4: the lost response</summary>

The gateway charges once per key. Where does the key you send it come from, and is it the same on a retry?
</details>

<details><summary>Step 5: ties</summary>

What makes the sort order unique? Compare the precision of a Postgres timestamp with that of a JavaScript `Date`.
</details>

## Review questions

Answer these without notes before moving on.

1. Which isolation level do you use, and what would `SERIALIZABLE` change?
2. How did you prevent overselling? Name one alternative and its trade-off.
3. The server crashes just after the gateway charges the card. What does the customer see, and how does the order recover?
4. Why is a declined payment different from an unknown one?
5. How long should idempotency keys be kept?
6. Show the query plan for page 2 of the order list. Which index does it use?
7. Why does another customer's order return 404 rather than 403?

## Done when

- [ ] `pnpm test:integration` and `pnpm check` pass
- [ ] `HLD.md` describes the two main flows
- [ ] The code has been reviewed and the questions answered
