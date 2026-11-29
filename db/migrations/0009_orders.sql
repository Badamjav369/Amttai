-- Paid places: one row per "I want my recipe to be VIP / Онцлох". The price and the days come from the server
-- (frontend/js/core/promo.js PLANS), never from the browser. When an order is paid (backend/orders.js) the recipe's
-- promo and promo_until are set; the time is added to what is left if the same place is still running.
CREATE TABLE orders (
  id         TEXT PRIMARY KEY,
  recipe_id  TEXT NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  user_id    TEXT REFERENCES users (id) ON DELETE SET NULL,
  plan       TEXT NOT NULL CHECK (plan IN ('spotlight', 'vip')),
  days       INTEGER NOT NULL,
  amount     INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  paid_at    TEXT
);
CREATE INDEX orders_recipe ON orders (recipe_id, status);
CREATE INDEX orders_user ON orders (user_id, created_at DESC);
