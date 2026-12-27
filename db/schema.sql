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
