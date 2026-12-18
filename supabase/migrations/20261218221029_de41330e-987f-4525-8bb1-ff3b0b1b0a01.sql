ALTER TABLE public.admission_requests ADD COLUMN pre_admissao_realizada boolean NOT NULL DEFAULT false;
CREATE FUNCTION public.protect_admission_pre_admissao() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF ((TG_OP = 'INSERT' AND NEW.pre_admissao_realizada) OR (TG_OP = 'UPDATE' AND NEW.pre_admissao_realizada IS DISTINCT FROM OLD.pre_admissao_realizada)) AND NOT app_security.internal_user_authorized() THEN
    RAISE EXCEPTION 'Somente o escritório pode alterar a pré-admissão.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.pre_admissao_realizada IS DISTINCT FROM OLD.pre_admissao_realizada THEN
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_admission_pre_admissao BEFORE INSERT OR UPDATE ON public.admission_requests FOR EACH ROW EXECUTE FUNCTION public.protect_admission_pre_admissao();