-- Given. The tests insert products and read `stock` directly, so keep these columns.
CREATE TABLE product (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents > 0),
  stock integer NOT NULL
);
