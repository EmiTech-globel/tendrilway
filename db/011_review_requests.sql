-- Review requests: one email per paid order, sent a few days after purchase by the daily cron.
-- Orders that are already paid or refunded are marked as sent, so nobody is asked about an old order. Run in the Neon SQL editor before deploying.
alter table orders add column if not exists review_request_sent_at timestamptz;
update orders set review_request_sent_at = coalesce(paid_at, created_at) where status in ('paid', 'refunded') and review_request_sent_at is null;
