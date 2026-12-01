CREATE TRIGGER on_auth_user_created_invited AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_invited();
INSERT INTO public.user_roles(user_id,role)
SELECT u.id,i.role FROM auth.users u JOIN public.invited_emails i ON i.email=public.normalize_email(u.email)
WHERE u.id='2c11c3e9-9efc-4773-b8f1-58d868d4f441' AND i.email='nataliacardoso.consultoriadp@gmail.com' AND i.role='ponto' AND NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=u.id)
ON CONFLICT(user_id,role) DO NOTHING;