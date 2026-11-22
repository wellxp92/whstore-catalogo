-- ==============================================================================
-- WH STORE — ENDURECIMENTO COMPLETO DE ROW LEVEL SECURITY (RLS) NO SUPABASE
-- Execute este script no SQL Editor do projeto Supabase (mtgthmajyipmyufvnjag)
-- para bloquear imediatamente exposição de PIN/e-mails, PII de clientes e escritas anônimas.
-- ==============================================================================

-- 1. Ativar RLS em TODAS as tabelas do schema public
ALTER TABLE IF EXISTS public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.customers ENABLE ROW LEVEL SECURITY;

-- 2. Remover políticas permissivas antigas (USING (true) / WITH CHECK (true))
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'store_settings',
        'products',
        'product_images',
        'categories',
        'banners',
        'orders',
        'customers'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- 3. Tabela auxiliar de administradores autorizados no Supabase Auth
-- (Somente quem fizer login autenticado no Supabase Auth com e-mail listado pode gravar)
CREATE OR REPLACE FUNCTION public.is_wh_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE(
    auth.role() = 'service_role'
    OR (
      auth.role() = 'authenticated'
      AND lower(COALESCE(auth.jwt() ->> 'email', '')) IN (
        'wellysondasilva92@gmail.com',
        'whstore081@gmail.com'
      )
    ),
    false
  );
$$;

-- 4. STORE_SETTINGS: NUNCA expor admin_pin ou authorized_emails para anon!
-- Revogar SELECT direto em colunas sensíveis para role anon/public
REVOKE ALL ON public.store_settings FROM anon;
GRANT SELECT (id, whatsapp_number, store_name, updated_at) ON public.store_settings TO anon;

CREATE POLICY "public_read_store_settings_safe"
  ON public.store_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "admin_write_store_settings"
  ON public.store_settings
  FOR ALL
  TO authenticated
  USING (public.is_wh_admin())
  WITH CHECK (public.is_wh_admin());

-- Recomenda-se também limpar/nular o campo legado admin_pin em texto claro caso não seja usado:
-- UPDATE public.store_settings SET admin_pin = NULL;

-- 5. VITRINE PÚBLICA (products, product_images, categories, banners)
-- Leitura liberada para visitantes (catálogo público); Escrita restrita a admins autenticados.
CREATE POLICY "public_read_products"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "admin_write_products"
  ON public.products
  FOR ALL
  TO authenticated
  USING (public.is_wh_admin())
  WITH CHECK (public.is_wh_admin());

CREATE POLICY "public_read_product_images"
  ON public.product_images
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "admin_write_product_images"
  ON public.product_images
  FOR ALL
  TO authenticated
  USING (public.is_wh_admin())
  WITH CHECK (public.is_wh_admin());

CREATE POLICY "public_read_categories"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "admin_write_categories"
  ON public.categories
  FOR ALL
  TO authenticated
  USING (public.is_wh_admin())
  WITH CHECK (public.is_wh_admin());

CREATE POLICY "public_read_banners"
  ON public.banners
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "admin_write_banners"
  ON public.banners
  FOR ALL
  TO authenticated
  USING (public.is_wh_admin())
  WITH CHECK (public.is_wh_admin());

-- 6. ORDERS & CUSTOMERS (DADOS PRIVADOS E FINANCEIROS)
-- Bloquear 100% da leitura/escrita anônima na tabela orders e customers!
REVOKE ALL ON public.orders FROM anon;
REVOKE ALL ON public.customers FROM anon;

CREATE POLICY "admin_only_orders"
  ON public.orders
  FOR ALL
  TO authenticated
  USING (public.is_wh_admin())
  WITH CHECK (public.is_wh_admin());

CREATE POLICY "admin_only_customers"
  ON public.customers
  FOR ALL
  TO authenticated
  USING (public.is_wh_admin())
  WITH CHECK (public.is_wh_admin());

-- ==============================================================================
-- VERIFICAÇÃO RÁPIDA APÓS EXECUTAR:
-- SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';
-- ==============================================================================
