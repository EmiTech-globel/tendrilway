-- Receipt emails: one per paid order. receipt_sent_at is claimed atomically so the webhook and the success page never both send.
-- Orders that are already paid or refunded are marked as sent, so nobody gets a late receipt for an old order.
alter table orders add column if not exists receipt_sent_at timestamptz;
update orders set receipt_sent_at = coalesce(paid_at, created_at) where status in ('paid', 'refunded') and receipt_sent_at is null;
