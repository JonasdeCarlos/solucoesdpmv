CREATE TABLE public.ponto_calculos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_by uuid NOT NULL DEFAULT auth.uid(),
 autor_email text NOT NULL DEFAULT '',
 empresa_nome text NOT NULL,
 empregado_nome text NOT NULL,
 competencia text NOT NULL,
 snapshot jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.ponto_calculos TO authenticated;
GRANT ALL ON public.ponto_calculos TO service_role;
REVOKE ALL ON public.ponto_calculos FROM anon;
ALTER TABLE public.ponto_calculos ENABLE ROW LEVEL SECURITY;
CREATE POLICY ponto_calculos_leitura ON public.ponto_calculos FOR SELECT TO authenticated USING (
 public.is_admin_or_master(auth.uid()) OR (created_by = auth.uid() AND (app_security.internal_user_authorized() OR public.has_role(auth.uid(), 'ponto')))
);
CREATE POLICY ponto_calculos_criacao ON public.ponto_calculos FOR INSERT TO authenticated WITH CHECK (
 created_by = auth.uid() AND (app_security.internal_user_authorized() OR public.has_role(auth.uid(), 'ponto'))
);
CREATE POLICY ponto_calculos_atualizacao ON public.ponto_calculos FOR UPDATE TO authenticated USING (
 created_by = auth.uid() AND (app_security.internal_user_authorized() OR public.has_role(auth.uid(), 'ponto'))
) WITH CHECK (
 created_by = auth.uid() AND (app_security.internal_user_authorized() OR public.has_role(auth.uid(), 'ponto'))
);
CREATE INDEX ponto_calculos_autor_idx ON public.ponto_calculos(created_by);
CREATE INDEX ponto_calculos_atualizado_idx ON public.ponto_calculos(updated_at DESC);
CREATE TRIGGER ponto_calculos_updated_at BEFORE UPDATE ON public.ponto_calculos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();