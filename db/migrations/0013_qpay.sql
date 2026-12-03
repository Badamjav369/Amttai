-- QPay: an order keeps the invoice QPay made for it (backend/qpay.js), so the same QR comes back while it waits and the
-- payment can be checked. invoice: JSON { qr, link, apps } as the payment window shows it.
ALTER TABLE orders ADD COLUMN invoice_id TEXT;
ALTER TABLE orders ADD COLUMN invoice TEXT;
CREATE UNIQUE INDEX orders_invoice ON orders (invoice_id) WHERE invoice_id IS NOT NULL;
