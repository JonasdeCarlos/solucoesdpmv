CREATE TABLE public.ai_user_usage (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, module text NOT NULL DEFAULT 'ponto', function_name text NOT NULL DEFAULT 'ocr-ponto', model text, status text NOT NULL DEFAULT 'started', prompt_tokens integer, completion_tokens integer, total_tokens integer, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.ai_user_usage TO authenticated;
GRANT ALL ON public.ai_user_usage TO service_role;
ALTER TABLE public.ai_user_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY ai_usage_read ON public.ai_user_usage FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.is_admin_or_master(auth.uid()));
CREATE INDEX ai_user_usage_user_date ON public.ai_user_usage(user_id,created_at);
CREATE TRIGGER ai_usage_updated BEFORE UPDATE ON public.ai_user_usage FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
ALTER TABLE public.ponto_ocr_audit ADD COLUMN user_id uuid DEFAULT auth.uid();
ALTER POLICY internal_authorized_only ON public.ponto_ocr_audit USING (app_security.internal_user_authorized() OR (user_id=auth.uid() AND public.has_role(auth.uid(),'ponto'))) WITH CHECK (app_security.internal_user_authorized() OR (user_id=auth.uid() AND public.has_role(auth.uid(),'ponto')));
CREATE POLICY ponto_own_audit ON public.ponto_ocr_audit FOR ALL TO authenticated USING (user_id=auth.uid() AND public.has_role(auth.uid(),'ponto')) WITH CHECK (user_id=auth.uid() AND public.has_role(auth.uid(),'ponto'));
CREATE OR REPLACE FUNCTION public.list_ai_user_usage(_from timestamptz, _to timestamptz) RETURNS TABLE (user_id uuid,email text,calls bigint,successful bigint,failed bigint,prompt_tokens bigint,completion_tokens bigint,total_tokens bigint,unknown_usage bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NOT public.is_admin_or_master(auth.uid()) THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
RETURN QUERY SELECT a.user_id,u.email::text,count(*),count(*) FILTER(WHERE a.status='success'),count(*) FILTER(WHERE a.status='error'),sum(a.prompt_tokens),sum(a.completion_tokens),sum(a.total_tokens),count(*) FILTER(WHERE a.total_tokens IS NULL) FROM public.ai_user_usage a LEFT JOIN auth.users u ON u.id=a.user_id WHERE a.created_at>=_from AND a.created_at<_to GROUP BY a.user_id,u.email;
END $$;
REVOKE ALL ON FUNCTION public.list_ai_user_usage(timestamptz,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_ai_user_usage(timestamptz,timestamptz) TO authenticated,service_role;