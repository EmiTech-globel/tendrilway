-- Records when the customer agreed to the Terms and Refund policy at checkout. Run in the Neon SQL editor before deploying.
alter table orders add column if not exists terms_accepted_at timestamptz;
