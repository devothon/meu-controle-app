-- =============================================================================
-- MEUS GASTOS (meu-controle-app) — MIGRAÇÃO ADITIVA v3.0 -> v3.1
-- =============================================================================
-- COMO USAR (100% IDEMPOTENTE E NÃO DESTRUTIVO):
-- 1. No painel do Supabase, abra "SQL Editor" -> "New query".
-- 2. Cole TODO este arquivo e clique em "Run" ANTES de publicar a v3.1 na Vercel.
-- 3. Nenhuma tabela, dado existente, hash ou política RLS será apagado.
-- =============================================================================

-- 1. TABELA: extra_incomes (Entradas unificadas do mês: Salário, Extras, Previstos e Extrato)
ALTER TABLE public.extra_incomes
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'recebido';

ALTER TABLE public.extra_incomes
  ADD COLUMN IF NOT EXISTS tag text NOT NULL DEFAULT 'Extra';

ALTER TABLE public.extra_incomes
  ADD COLUMN IF NOT EXISTS recurring_id uuid;

ALTER TABLE public.extra_incomes
  ADD COLUMN IF NOT EXISTS import_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS extra_incomes_user_import_hash_idx
  ON public.extra_incomes (user_id, import_hash)
  WHERE import_hash IS NOT NULL AND deleted_at IS NULL;

-- 2. TABELA: recurring_expenses (Modelos mensais: Contas fixas, Contas variáveis e Entradas)
ALTER TABLE public.recurring_expenses
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'expense';

ALTER TABLE public.recurring_expenses
  ADD COLUMN IF NOT EXISTS is_variable_amount boolean NOT NULL DEFAULT false;

ALTER TABLE public.recurring_expenses
  ADD COLUMN IF NOT EXISTS match_keywords jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.recurring_expenses
  ADD COLUMN IF NOT EXISTS income_tag text;

-- 3. TABELA: expenses (Suporte a contas variáveis estimadas e vínculo recorrente)
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS is_estimated boolean NOT NULL DEFAULT false;

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS estimated_amount numeric;

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS recurring_id uuid;

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS installment_group_id uuid;

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS installment_number int;

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS installment_total int;

-- 4. TABELA: monthly_plans (Modo de orçamento fixo em R$ ou percentual %)
ALTER TABLE public.monthly_plans
  ADD COLUMN IF NOT EXISTS budget_mode text NOT NULL DEFAULT 'fixed';
