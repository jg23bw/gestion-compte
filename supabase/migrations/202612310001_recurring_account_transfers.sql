-- Permet de programmer un virement entre deux comptes.
alter table public.recurring_templates
  add column if not exists transfer_account_id text;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.recurring_templates'::regclass and conname = 'recurring_templates_transfer_account_fk') then
    alter table public.recurring_templates add constraint recurring_templates_transfer_account_fk
      foreign key (user_id, transfer_account_id) references public.accounts(user_id, id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.recurring_templates'::regclass and conname = 'recurring_templates_distinct_accounts') then
    alter table public.recurring_templates add constraint recurring_templates_distinct_accounts
      check (transfer_account_id is null or transfer_account_id <> account_id);
  end if;
end $$;

notify pgrst, 'reload schema';
