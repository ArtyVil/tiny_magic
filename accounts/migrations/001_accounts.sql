-- Everyone who has an account. There is no email address, only a name.
create table accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '^[A-Za-z0-9_-]{3,14}$'),
  name_key text generated always as (lower(name)) stored unique,
  password text not null,                 -- scrypt, with its salt
  recovery text not null,                 -- hash of the player's own recovery code
  reset text,                             -- hash of a code from an admin
  reset_until timestamptz,
  role text not null default 'player' check (role in ('player', 'admin', 'super')),
  blocked boolean not null default false,
  created timestamptz not null default now(),
  seen timestamptz not null default now()
);
create unique index one_super on accounts (role) where role = 'super';

-- Who is signed in. Only hashes, so a copy of this table signs nobody in.
create table sessions (
  token text primary key,
  account uuid not null references accounts on delete cascade,
  until timestamptz not null
);
create index sessions_account on sessions (account);

-- What the game remembers for a player.
create table saves (
  account uuid primary key references accounts on delete cascade,
  found text[] not null default '{}',     -- changed spells they have made
  run double precision,                   -- best lantern run, in seconds
  build jsonb,                            -- character and elements
  settings jsonb,
  saved timestamptz not null default now()
);

-- Counts attempts to sign in and sign up. `who` is a name or a keyed hash of an address.
create table tries (who text primary key, count int not null, until timestamptz not null);

-- The message on the title screen. One row at most.
create table notice (one boolean primary key default true check (one), text text not null, changed timestamptz not null default now());

-- What admins did. Names are kept as text, so a line outlives the account.
create table log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin text not null, what text not null, whom text,
  hidden boolean not null default false
);

-- Characters that belong to one admin each, and how they are tuned.
create table specials (character text primary key, account uuid references accounts on delete set null, tuning jsonb not null default '{}');

-- Lets the match server check who may play a special character. Each works once.
create table passes (token text primary key, account uuid not null references accounts on delete cascade, character text not null, until timestamptz not null);
