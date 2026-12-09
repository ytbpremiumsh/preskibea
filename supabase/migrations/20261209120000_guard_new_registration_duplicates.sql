-- Existing registrations have no fingerprint and remain untouched.
alter table public.registrations
  add column if not exists registration_fingerprint text;

create unique index if not exists registrations_new_fingerprint_key
  on public.registrations (registration_fingerprint)
  where registration_fingerprint is not null;
