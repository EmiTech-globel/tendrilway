-- Contact form messages.
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null default 'other' check (topic in ('order','download','refund','other')),
  order_ref text,
  message text not null check (char_length(message) between 10 and 4000),
  status text not null default 'new' check (status in ('new','read','replied','spam')),
  clerk_user_id text,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_status_idx on contact_messages (status, created_at desc);
