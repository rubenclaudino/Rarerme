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

-- Players and answers only keep the day, so that a time can't be matched with when someone was seen playing, or with the
-- logs of another service. `joined` counts players in the order they came, for "You are player 5".
alter table players add column if not exists joined bigint;
create sequence if not exists players_joined owned by players.joined;
do $$ begin
  if exists (select 1 from players where joined is null) then
    update players p set joined = o.n
      from (select id, row_number() over (order by created_at, id) as n from players) o where o.id = p.id;
    perform setval('players_joined', (select max(joined) from players));
  end if;
end $$;
alter table players alter column joined set default nextval('players_joined');
alter table players alter column joined set not null;
alter table players alter column created_at set default date_trunc('day', now());
alter table answers alter column answered_at set default date_trunc('day', now());
update players set created_at = date_trunc('day', created_at) where created_at <> date_trunc('day', created_at);
update answers set answered_at = date_trunc('day', answered_at) where answered_at <> date_trunc('day', answered_at);

create index if not exists answers_question_option on answers (question_id, option_id);

-- How a player signs in, so that they can carry on from another device. `key` is a keyed hash of a Google account number
-- or an email address (lib/accounts.ts). The number, the address and any name are never stored.
create table if not exists logins (
  key text primary key,
  player_id uuid not null references players (id) on delete cascade
);
alter table logins drop column if exists created_at;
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
