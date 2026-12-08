-- =============================================================================
-- MEUS GASTOS (meu-controle-app) — SCHEMA COMPLETO SUPABASE (POSTGRESQL + RLS + STORAGE)
-- =============================================================================
-- COMO USAR:
-- 1. No painel do Supabase, abra "SQL Editor" -> "New query".
-- 2. Cole TODO este arquivo e clique em "Run".
-- 3. Este script é idempotente: pode ser executado mais de uma vez sem erro.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABELA: user_profiles (Tema e Planejamento Padrão do Usuário)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'azul',
  default_plan jsonb NOT NULL DEFAULT '{"salary":0,"investmentGoal":0,"limits":{"fixas":0,"rotina":0,"lazer":0}}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_profiles_select_own" ON public.user_profiles;
CREATE POLICY "user_profiles_select_own" ON public.user_profiles
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_profiles_insert_own" ON public.user_profiles;
CREATE POLICY "user_profiles_insert_own" ON public.user_profiles
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_profiles_update_own" ON public.user_profiles;
CREATE POLICY "user_profiles_update_own" ON public.user_profiles
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_profiles_delete_own" ON public.user_profiles;
CREATE POLICY "user_profiles_delete_own" ON public.user_profiles
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 2. TABELA: monthly_plans (Planejamentos Específicos por Mês YYYY-MM)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  month_key text NOT NULL,
  salary numeric NOT NULL DEFAULT 0,
  investment_goal numeric NOT NULL DEFAULT 0,
  limits jsonb NOT NULL DEFAULT '{"fixas":0,"rotina":0,"lazer":0}'::jsonb,
  budget_mode text NOT NULL DEFAULT 'fixed',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, month_key)
);

CREATE INDEX IF NOT EXISTS monthly_plans_user_updated_idx
  ON public.monthly_plans (user_id, updated_at);

ALTER TABLE public.monthly_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "monthly_plans_select_own" ON public.monthly_plans;
CREATE POLICY "monthly_plans_select_own" ON public.monthly_plans
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "monthly_plans_insert_own" ON public.monthly_plans;
CREATE POLICY "monthly_plans_insert_own" ON public.monthly_plans
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "monthly_plans_update_own" ON public.monthly_plans;
CREATE POLICY "monthly_plans_update_own" ON public.monthly_plans
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "monthly_plans_delete_own" ON public.monthly_plans;
CREATE POLICY "monthly_plans_delete_own" ON public.monthly_plans
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 3. TABELA: expenses (Gastos com Soft-Delete, Deduplicação de Extrato e Metadados de Anexo)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date text NOT NULL,
  description text NOT NULL,
  amount numeric NOT NULL,
  category text NOT NULL,
  payment_method text NOT NULL,
  status text NOT NULL DEFAULT 'pago',
  is_estimated boolean NOT NULL DEFAULT false,
  estimated_amount numeric,
  import_hash text,
  recurring_id uuid,
  installment_group_id uuid,
  installment_number int,
  installment_total int,
  attachment_meta jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- Índice único parcial: impede duplicação de extratos bancários ativos por usuário
CREATE UNIQUE INDEX IF NOT EXISTS expenses_user_import_hash_uniq
  ON public.expenses (user_id, import_hash)
  WHERE import_hash IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS expenses_user_updated_idx
  ON public.expenses (user_id, updated_at);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "expenses_select_own" ON public.expenses;
CREATE POLICY "expenses_select_own" ON public.expenses
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "expenses_insert_own" ON public.expenses;
CREATE POLICY "expenses_insert_own" ON public.expenses
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "expenses_update_own" ON public.expenses;
CREATE POLICY "expenses_update_own" ON public.expenses
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "expenses_delete_own" ON public.expenses;
CREATE POLICY "expenses_delete_own" ON public.expenses
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 4. TABELA: extra_incomes (Entradas do Mês: Salário, Extras, Previstos e Extrato)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.extra_incomes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date text NOT NULL,
  description text NOT NULL,
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'recebido',
  tag text NOT NULL DEFAULT 'Extra',
  recurring_id uuid,
  import_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS extra_incomes_user_import_hash_idx
  ON public.extra_incomes (user_id, import_hash)
  WHERE import_hash IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS extra_incomes_user_updated_idx
  ON public.extra_incomes (user_id, updated_at);

ALTER TABLE public.extra_incomes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "extra_incomes_select_own" ON public.extra_incomes;
CREATE POLICY "extra_incomes_select_own" ON public.extra_incomes
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "extra_incomes_insert_own" ON public.extra_incomes;
CREATE POLICY "extra_incomes_insert_own" ON public.extra_incomes
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "extra_incomes_update_own" ON public.extra_incomes;
CREATE POLICY "extra_incomes_update_own" ON public.extra_incomes
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "extra_incomes_delete_own" ON public.extra_incomes;
CREATE POLICY "extra_incomes_delete_own" ON public.extra_incomes
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 5. TABELA: recurring_expenses (Contas Fixas Mensais Recorrentes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recurring_expenses (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description text NOT NULL,
  amount numeric NOT NULL,
  category text NOT NULL,
  payment_method text NOT NULL,
  day_of_month int NOT NULL,
  active boolean NOT NULL DEFAULT true,
  kind text NOT NULL DEFAULT 'expense',
  is_variable_amount boolean NOT NULL DEFAULT false,
  match_keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
  income_tag text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS recurring_expenses_user_updated_idx
  ON public.recurring_expenses (user_id, updated_at);

ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "recurring_expenses_select_own" ON public.recurring_expenses;
CREATE POLICY "recurring_expenses_select_own" ON public.recurring_expenses
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recurring_expenses_insert_own" ON public.recurring_expenses;
CREATE POLICY "recurring_expenses_insert_own" ON public.recurring_expenses
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recurring_expenses_update_own" ON public.recurring_expenses;
CREATE POLICY "recurring_expenses_update_own" ON public.recurring_expenses
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recurring_expenses_delete_own" ON public.recurring_expenses;
CREATE POLICY "recurring_expenses_delete_own" ON public.recurring_expenses
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 6. TABELA: investments (Aportes e Índices de Rendimento CDI / Selic / Poupança)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.investments (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date text NOT NULL,
  amount numeric NOT NULL,
  type text NOT NULL,
  institution_or_goal text NOT NULL,
  yield_type text,
  yield_percent numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS investments_user_updated_idx
  ON public.investments (user_id, updated_at);

ALTER TABLE public.investments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "investments_select_own" ON public.investments;
CREATE POLICY "investments_select_own" ON public.investments
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "investments_insert_own" ON public.investments;
CREATE POLICY "investments_insert_own" ON public.investments
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "investments_update_own" ON public.investments;
CREATE POLICY "investments_update_own" ON public.investments
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "investments_delete_own" ON public.investments;
CREATE POLICY "investments_delete_own" ON public.investments
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 7. TABELA: import_rules (Regras Aprendidas e Ignoradas de Extratos Bancários)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.import_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  merchant_key text NOT NULL,
  rule_type text NOT NULL CHECK (rule_type IN ('category', 'ignore')),
  category text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (user_id, merchant_key)
);

CREATE INDEX IF NOT EXISTS import_rules_user_updated_idx
  ON public.import_rules (user_id, updated_at);

ALTER TABLE public.import_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "import_rules_select_own" ON public.import_rules;
CREATE POLICY "import_rules_select_own" ON public.import_rules
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "import_rules_insert_own" ON public.import_rules;
CREATE POLICY "import_rules_insert_own" ON public.import_rules
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "import_rules_update_own" ON public.import_rules;
CREATE POLICY "import_rules_update_own" ON public.import_rules
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "import_rules_delete_own" ON public.import_rules;
CREATE POLICY "import_rules_delete_own" ON public.import_rules
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 8. SUPABASE STORAGE: Bucket Privado "receipts" (Fotos e PDFs por Usuário)
-- -----------------------------------------------------------------------------
-- Cria automaticamente o bucket privado "receipts" (limite 5 MB por arquivo)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880;

-- Políticas RLS em storage.objects: cada usuário acessa apenas a pasta `{(select auth.uid())}/*`
DROP POLICY IF EXISTS "receipts_select_own_folder" ON storage.objects;
CREATE POLICY "receipts_select_own_folder" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "receipts_insert_own_folder" ON storage.objects;
CREATE POLICY "receipts_insert_own_folder" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "receipts_update_own_folder" ON storage.objects;
CREATE POLICY "receipts_update_own_folder" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "receipts_delete_own_folder" ON storage.objects;
CREATE POLICY "receipts_delete_own_folder" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );
