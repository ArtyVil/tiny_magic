-- How often each spell has worked, for the rapid cast. A copy that is behind never takes any away.
alter table saves add column casts jsonb not null default '{}';
