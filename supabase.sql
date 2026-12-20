-- Au menu : base de données de synchronisation.
-- À coller une seule fois dans Supabase → SQL Editor → New query → Run.

create table if not exists public.items (
  user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  col        text        not null,
  id         text        not null,
  data       jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, col, id)
);

create index if not exists items_user_updated on public.items (user_id, updated_at);

-- Chaque personne ne voit et ne modifie que ses propres données.
alter table public.items enable row level security;

drop policy if exists "lire ses donnees" on public.items;
drop policy if exists "ajouter ses donnees" on public.items;
drop policy if exists "modifier ses donnees" on public.items;
drop policy if exists "supprimer ses donnees" on public.items;
create policy "lire ses donnees"      on public.items for select using (auth.uid() = user_id);
create policy "ajouter ses donnees"   on public.items for insert with check (auth.uid() = user_id);
create policy "modifier ses donnees"  on public.items for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "supprimer ses donnees" on public.items for delete using (auth.uid() = user_id);

-- Une version plus ancienne d'un élément n'écrase jamais une plus récente
-- (cas d'un appareil resté hors ligne longtemps).
create or replace function public.items_keep_newest() returns trigger
language plpgsql as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end $$;

drop trigger if exists items_keep_newest on public.items;
create trigger items_keep_newest before update on public.items
for each row execute function public.items_keep_newest();

-- Synchronisation en temps réel entre appareils.
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; end $$;
