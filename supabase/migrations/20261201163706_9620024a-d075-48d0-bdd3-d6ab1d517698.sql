REVOKE EXECUTE ON FUNCTION public.list_ai_user_usage(timestamptz,timestamptz) FROM authenticated;
ALTER TABLE public.ai_user_usage ADD COLUMN user_email text;
ALTER POLICY "Authenticated full access ponto_ocr_audit" ON public.ponto_ocr_audit USING (app_security.internal_user_authorized() OR (user_id=auth.uid() AND public.has_role(auth.uid(),'ponto'))) WITH CHECK (app_security.internal_user_authorized() OR (user_id=auth.uid() AND public.has_role(auth.uid(),'ponto')));
DROP POLICY ponto_own_audit ON public.ponto_ocr_audit;