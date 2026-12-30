# High-level design

## Context

Customers place orders for products with limited stock, then pay through an external gateway. The API must never oversell, never charge twice, and give a clear answer when a payment's outcome is unknown.

## Stack

Plain TypeScript, Express, PostgreSQL (`pg`, no ORM, so that SQL and locks stay visible), Vitest.

## Bounded contexts

- `orders`: orders, stock reservation and payments.

## Main flows

To be written during step 1a: place an order, pay for an order.
