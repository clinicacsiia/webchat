-- Fluxo: identidade verificada → vínculo persistente → autorização nas fases seguintes.
-- Versão 1.0 — 01/12/2026 / Mudança: cria a estrutura privada de vínculo com Supabase Auth.
-- Reversão: manter a tabela e seus vínculos. Esta etapa não altera rotas ou credenciais.
begin;

create table if not exists public.app_paciente_auth (
  paciente_id uuid primary key references public.app_paciente(id) on delete cascade,
  auth_user_id uuid not null unique references auth.users(id) on delete restrict,
  vinculado_em timestamptz not null default now()
);

alter table public.app_paciente_auth enable row level security;
revoke all on table public.app_paciente_auth from public, anon, authenticated;
revoke all on table public.app_paciente_auth from service_role;

commit;
