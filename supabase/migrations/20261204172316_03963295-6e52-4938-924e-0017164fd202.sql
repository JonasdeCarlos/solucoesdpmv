ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS cnae_principal text,
  ADD COLUMN IF NOT EXISTS cnae_descricao text;

CREATE TABLE public.aso_solicitacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clientes(id),
  tipo_exame text NOT NULL CHECK (tipo_exame IN ('ADMISSIONAL','PERIODICO','RETORNO_TRABALHO','MUDANCA_RISCO','DEMISSIONAL')),
  trabalhador_nome text NOT NULL,
  trabalhador_nascimento date,
  trabalhador_rg text,
  trabalhador_rg_orgao text,
  trabalhador_cpf text NOT NULL,
  cargo_id uuid REFERENCES public.cargos(id),
  cargo_nome text NOT NULL,
  cbo text NOT NULL,
  cbo_titulo_oficial text,
  cbo_validacao text CHECK (cbo_validacao IN ('VALIDADO_MTE','CONFIRMADO_USUARIO')),
  empresa_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  documento_path text,
  ia_extracao jsonb,
  data_emissao date NOT NULL DEFAULT current_date,
  local_emissao text NOT NULL DEFAULT 'Monte Verde',
  pdf_path text,
  status text NOT NULL DEFAULT 'RASCUNHO' CHECK (status IN ('RASCUNHO','EMITIDO','CANCELADO')),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.aso_solicitacoes TO authenticated;
GRANT ALL ON public.aso_solicitacoes TO service_role;
ALTER TABLE public.aso_solicitacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "aso_internal_authorized" ON public.aso_solicitacoes
  FOR ALL TO authenticated
  USING (app_security.internal_user_authorized())
  WITH CHECK (app_security.internal_user_authorized());

CREATE TRIGGER trg_aso_solicitacoes_updated
  BEFORE UPDATE ON public.aso_solicitacoes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "aso_documents_internal_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'aso-documentos' AND app_security.internal_user_authorized());
CREATE POLICY "aso_documents_internal_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'aso-documentos' AND app_security.internal_user_authorized());
CREATE POLICY "aso_documents_internal_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'aso-documentos' AND app_security.internal_user_authorized())
  WITH CHECK (bucket_id = 'aso-documentos' AND app_security.internal_user_authorized());
CREATE POLICY "aso_documents_internal_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'aso-documentos' AND app_security.internal_user_authorized());