CREATE INDEX IF NOT EXISTS aso_solicitacoes_client_id_idx ON public.aso_solicitacoes (client_id);
CREATE INDEX IF NOT EXISTS aso_solicitacoes_cargo_id_idx ON public.aso_solicitacoes (cargo_id);
CREATE INDEX IF NOT EXISTS aso_solicitacoes_created_at_idx ON public.aso_solicitacoes (created_at DESC);