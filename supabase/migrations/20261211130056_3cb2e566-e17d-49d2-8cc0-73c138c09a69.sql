CREATE TABLE public.decimo_terceiro_recibos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_by uuid NOT NULL DEFAULT auth.uid(),
 empresa_id uuid,
 funcionario_chave text NOT NULL,
 funcionario_nome text NOT NULL,
 ano integer NOT NULL,
 tipo text NOT NULL,
 entradas jsonb NOT NULL,
 resultado jsonb NOT NULL,
 tabelas jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.decimo_terceiro_recibos TO authenticated;
GRANT ALL ON public.decimo_terceiro_recibos TO service_role;
ALTER TABLE public.decimo_terceiro_recibos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal office can read thirteenth receipts" ON public.decimo_terceiro_recibos FOR SELECT TO authenticated USING ((SELECT app_security.internal_user_authorized()));
CREATE POLICY "Internal office can create thirteenth receipts" ON public.decimo_terceiro_recibos FOR INSERT TO authenticated WITH CHECK ((SELECT app_security.internal_user_authorized()) AND created_by = (SELECT auth.uid()));
CREATE POLICY "Internal office can update thirteenth receipts" ON public.decimo_terceiro_recibos FOR UPDATE TO authenticated USING ((SELECT app_security.internal_user_authorized())) WITH CHECK ((SELECT app_security.internal_user_authorized()));
CREATE POLICY "Internal office can delete thirteenth receipts" ON public.decimo_terceiro_recibos FOR DELETE TO authenticated USING ((SELECT app_security.internal_user_authorized()));
CREATE INDEX decimo_terceiro_historico_idx ON public.decimo_terceiro_recibos (empresa_id, funcionario_chave, ano, created_at);
CREATE TRIGGER decimo_terceiro_updated_at BEFORE UPDATE ON public.decimo_terceiro_recibos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();