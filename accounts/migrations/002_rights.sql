-- What each admin may do. Whoever is an admin already keeps every right, and for a player it means nothing.
alter table accounts add column rights text[] not null default '{block,reset,delete,appoint,notice,log}';
