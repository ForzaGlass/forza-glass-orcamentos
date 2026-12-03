export const SUPABASE_SQL_SCRIPT = `-- ============================================================================
-- FORZA GLASS — SCRIPT SQL COMPLETO PARA SUPABASE (SQL EDITOR)
-- Cole este script no SQL Editor do seu projeto Supabase e clique em "RUN".
-- ============================================================================

-- 1. Tabela de Configurações Gerais (Registro único id = 1)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  company_name TEXT NOT NULL DEFAULT 'Forza Glass',
  slogan TEXT NOT NULL DEFAULT 'Seu Projeto, Nossa Missão',
  logo_url TEXT DEFAULT '',
  access_pin TEXT NOT NULL DEFAULT '1234',
  whatsapp_team TEXT NOT NULL DEFAULT '021 997139312',
  instagram_url TEXT NOT NULL DEFAULT 'https://instagram.com/forzaglass',
  default_validity_days INTEGER NOT NULL DEFAULT 10,
  institutional_story TEXT NOT NULL DEFAULT '',
  art_cost NUMERIC(10,2) NOT NULL DEFAULT 103.00,
  helper_daily_rate NUMERIC(10,2) NOT NULL DEFAULT 180.00,
  fuel_cost NUMERIC(10,2) NOT NULL DEFAULT 80.00,
  insumos_percent NUMERIC(5,2) NOT NULL DEFAULT 5.00,
  infinite_pay_rates JSONB NOT NULL DEFAULT '{}'::jsonb,
  pix_key TEXT DEFAULT '',
  pix_holder TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS pix_key TEXT DEFAULT '';

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS pix_holder TEXT DEFAULT '';

-- 2. Tabela de Marcas Parceiras
CREATE TABLE IF NOT EXISTS public.partner_brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT DEFAULT '',
  certification_seal TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabela de Produtos / Kits
CREATE TABLE IF NOT EXISTS public.catalog_products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  brand_id TEXT REFERENCES public.partner_brands(id) ON DELETE SET NULL,
  photo_url TEXT DEFAULT '',
  detail_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  technical_differentials TEXT DEFAULT '',
  allow_3m BOOLEAN NOT NULL DEFAULT TRUE,
  cost_3m NUMERIC(10,2) NOT NULL DEFAULT 0,
  allow_6m BOOLEAN NOT NULL DEFAULT TRUE,
  cost_6m NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_raw_unpainted BOOLEAN NOT NULL DEFAULT FALSE,
  is_premium BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.catalog_products
  ADD COLUMN IF NOT EXISTS is_raw_unpainted BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.catalog_products
  ADD COLUMN IF NOT EXISTS is_premium BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.catalog_products
  ADD COLUMN IF NOT EXISTS detail_photos JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 4. Tabela de Tipos e Espessuras de Vidro
CREATE TABLE IF NOT EXISTS public.glass_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  thickness_mm INTEGER NOT NULL DEFAULT 8,
  price_per_m2 NUMERIC(10,2) NOT NULL DEFAULT 0,
  brand_id TEXT REFERENCES public.partner_brands(id) ON DELETE SET NULL
);

ALTER TABLE public.glass_types
  ADD COLUMN IF NOT EXISTS brand_id TEXT REFERENCES public.partner_brands(id) ON DELETE SET NULL;

-- 5. Tabela de Cores de Acabamento
CREATE TABLE IF NOT EXISTS public.finish_colors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  hex_code TEXT NOT NULL DEFAULT '#111827'
);

-- 6. Tabela de Estoque de Sobras (Retalhos)
CREATE TABLE IF NOT EXISTS public.leftover_stock (
  id TEXT PRIMARY KEY,
  product_id TEXT,
  product_name TEXT NOT NULL,
  brand_name TEXT DEFAULT '',
  color_name TEXT NOT NULL,
  length_meters NUMERIC(10,2) NOT NULL,
  source_quote_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Tabela de Orçamentos e Propostas Comerciais
CREATE TABLE IF NOT EXISTS public.quotes (
  id TEXT PRIMARY KEY,
  public_token TEXT UNIQUE NOT NULL,
  quote_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Visita Agendada',
  client_name TEXT NOT NULL,
  client_phone TEXT DEFAULT '',
  client_address TEXT DEFAULT '',
  client_document TEXT DEFAULT '',
  visit_datetime TEXT DEFAULT '',
  validity_days INTEGER NOT NULL DEFAULT 10,
  valid_until TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  warranties JSONB NOT NULL DEFAULT '[]'::jsonb,
  internal_costs JSONB NOT NULL DEFAULT '{}'::jsonb,
  pricing JSONB NOT NULL DEFAULT '{}'::jsonb,
  stock_committed BOOLEAN NOT NULL DEFAULT FALSE,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS warranties JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS client_zip_code TEXT DEFAULT '';

ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS execution_deadline TEXT DEFAULT '';

ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS payment_terms JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS approval_code TEXT DEFAULT '';

-- 8. Tabela de Cadastro de Clientes (com CPF/CNPJ e CEP)
CREATE TABLE IF NOT EXISTS public.clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  document TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  cep TEXT DEFAULT '',
  address TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices úteis para link público e funil
CREATE INDEX IF NOT EXISTS idx_quotes_public_token ON public.quotes(public_token);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON public.quotes(status);

-- ============================================================================
-- POLÍTICAS DE ACESSO (RLS) PARA INTEGRAÇÃO DIRETA PELO APP
-- ============================================================================
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glass_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finish_colors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leftover_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'app_settings',
    'partner_brands',
    'catalog_products',
    'glass_types',
    'finish_colors',
    'leftover_stock',
    'quotes',
    'clients'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "forza_public_all_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "forza_public_all_%s" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', tbl, tbl);
  END LOOP;
END $$;

-- ============================================================================
-- BUCKET DE IMAGENS (STORAGE) PARA LOGOS E FOTOS DE PRODUTOS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('forza-assets', 'forza-assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "forza_assets_public_read" ON storage.objects;
CREATE POLICY "forza_assets_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'forza-assets');

DROP POLICY IF EXISTS "forza_assets_public_insert" ON storage.objects;
CREATE POLICY "forza_assets_public_insert"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'forza-assets');

DROP POLICY IF EXISTS "forza_assets_public_update" ON storage.objects;
CREATE POLICY "forza_assets_public_update"
  ON storage.objects FOR UPDATE TO anon, authenticated
  USING (bucket_id = 'forza-assets');

-- ============================================================================
-- DADOS INICIAIS (MARCAS PARCEIRAS E CONFIGURAÇÃO PADRÃO)
-- ============================================================================
INSERT INTO public.partner_brands (id, name, logo_url, certification_seal)
VALUES
  ('brand-olgacolor', 'Olgacolor', '', 'Sistema testado e aprovado conforme normas de resistência pelo Instituto Falcão Bauer'),
  ('brand-ideia-glass', 'Ideia Glass', '', ''),
  ('brand-al-industria', 'AL Indústria', '', ''),
  ('brand-guardian', 'Guardian Glass', '', 'Vidro float e temperado de alta pureza ótica conforme normas ABNT NBR 14698 / Guardian Industries'),
  ('brand-agc', 'AGC Vidros', '', 'Vidros e espelhos ecológicos sem cobre com certificação técnica internacional AGC')
ON CONFLICT (id) DO NOTHING;
`;
