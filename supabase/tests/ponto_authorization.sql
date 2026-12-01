-- Read-only regression checks. Each result must be true.
SELECT
  (SELECT count(*) = 1 AND bool_and(role = 'ponto'::public.app_role)
   FROM public.user_roles
   WHERE user_id = '2c11c3e9-9efc-4773-b8f1-58d868d4f441') AS natalia_only_ponto,
  EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND tgfoid = 'public.handle_new_user_invited()'::regprocedure
      AND NOT tgisinternal AND tgenabled = 'O'
      AND (tgtype & 4) = 4 AND (tgtype & 1) = 1 AND (tgtype & 2) = 0
  ) AS invited_signup_assigns_role,
  has_table_privilege('authenticated', 'public.user_roles', 'SELECT') AS authenticated_can_read_role;