-- SmartSummit · formulário "Fale conosco" do site público
-- Copie este arquivo para supabase/migrations/ do repositório SmartSystem e aplique como as outras
-- migrações (`npx supabase db push`), ou rode no SQL Editor do projeto.
--
-- Segue os mesmos princípios do esquema inicial:
--   * o visitante (anon) não lê nada: só grava pela função submit_contact (security definer);
--   * a equipe lê pela RLS, por edição e permissão do módulo "site";
--   * cada mensagem vira notificação no backoffice.
-- O Media Kit da página Patrocine usa a função que já existe, submit_lead (kind = 'patrocinio').

-- Seguro para produção: não apaga nem altera nada que já exista.
-- Se a tabela contacts ou a função submit_contact já existirem, o script para antes de mudar qualquer coisa.
-- Tudo roda numa transação: ou aplica inteiro, ou não aplica nada.

begin;

do $$
begin
  if to_regclass('public.contacts') is not null then
    raise exception 'A tabela public.contacts já existe: nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc where proname = 'submit_contact' and pronamespace = 'public'::regnamespace) then
    raise exception 'A função public.submit_contact já existe: nada foi alterado.';
  end if;
end $$;

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) <= 254),
  company text not null default '' check (char_length(company) <= 120),
  message text not null check (char_length(message) between 1 and 4000),
  tracking jsonb not null default '{}'::jsonb,   -- utm_*, fbclid, gclid, _fbp/_fbc, página e versão A/B
  status text not null default 'novo' check (status in ('novo','respondido','arquivado')),
  created_at timestamptz not null default now()
);
create index contacts_event_created_idx on public.contacts (event_id, created_at desc);

alter table public.contacts enable row level security;

create policy contacts_select on public.contacts for select to authenticated
  using (event_id = public.current_event_id() and public.can('site', 'ver'));
create policy contacts_update on public.contacts for update to authenticated
  using (event_id = public.current_event_id() and public.can('site', 'editar'));
create policy contacts_delete on public.contacts for delete to authenticated
  using (event_id = public.current_event_id() and public.can('site', 'excluir'));

grant select, update, delete on public.contacts to authenticated;
grant all on public.contacts to service_role;

create function public.submit_contact(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare ev uuid := (p->>'eventId')::uuid;
begin
  if ev is null or not exists (select 1 from events where id = ev) then raise exception 'Edição inválida'; end if;
  if coalesce(trim(p->>'name'),'') = '' or (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or coalesce(trim(p->>'message'),'') = '' then
    raise exception 'Dados inválidos';
  end if;
  insert into contacts (event_id, name, email, company, message, tracking)
  values (ev, left(trim(p->>'name'),120), left(trim(p->>'email'),254), left(coalesce(p->>'company',''),120),
          left(trim(p->>'message'),4000),
          case when jsonb_typeof(p->'tracking') = 'object' then p->'tracking' else '{}'::jsonb end);
  insert into notifications (event_id, kind, title, body, href)
  values (ev, 'sistema', 'Nova mensagem pelo site',
          format('%s (%s) · %s · %s', trim(p->>'name'), coalesce(nullif(p->>'company',''),'sem empresa'), trim(p->>'email'),
                 left(trim(p->>'message'), 140)),
          null);
end $$;
-- Por padrão o Postgres deixa qualquer papel executar funções novas; aqui limitamos a anon e authenticated (vale só para esta função nova).
revoke all on function public.submit_contact(jsonb) from public;
grant execute on function public.submit_contact(jsonb) to anon, authenticated;

commit;
