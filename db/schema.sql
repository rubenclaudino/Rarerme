-- Safe to run more than once.
create table if not exists players (
  id uuid primary key,
  created_at timestamptz not null default now(),
  -- null = not asked yet, true = agreed to store personal answers, false = declined
  personal_ok boolean
);

create table if not exists answers (
  player_id uuid not null references players (id) on delete cascade,
  question_id text not null,
  option_id text not null,
  answered_at timestamptz not null default now(),
  primary key (player_id, question_id)
);

create index if not exists answers_question_option on answers (question_id, option_id);

-- How a player signs in, so that they can carry on from another device. `key` is a keyed hash of an email address or a
-- Google account number (lib/accounts.ts). The address itself, and any name, are never stored.
create table if not exists logins (
  key text primary key,
  player_id uuid not null references players (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists logins_player on logins (player_id);

-- Codes sent by email. Hashed, valid for ten minutes and five tries, and removed after a day.
create table if not exists codes (
  id bigint generated always as identity primary key,
  key text not null,
  code_hash text not null,
  tries int not null default 0,
  used boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists codes_key on codes (key, created_at);
