create table if not exists public.motivos_rescisao (
  codigo text primary key,
  rotulo text not null,
  subtitulo text not null,
  motivo_extenso text not null,
  aviso_previo text not null check (aviso_previo in ('indenizado','cumprido_ou_descontado','metade_indenizado','nao_se_aplica')),
  multa_fgts_percentual numeric not null default 0,
  declaracao text,
  ativo boolean not null default true,
  ordem int not null default 0,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.motivos_rescisao to authenticated;
grant all on public.motivos_rescisao to service_role;
alter table public.motivos_rescisao enable row level security;
create policy "motivos_rescisao_internos" on public.motivos_rescisao for all to authenticated
  using (app_security.internal_user_authorized()) with check (app_security.internal_user_authorized());
insert into public.motivos_rescisao (codigo,rotulo,subtitulo,motivo_extenso,aviso_previo,multa_fgts_percentual,declaracao,ativo,ordem) values
('pedido_demissao','Pedido de demissão','Pedido de demissão','pedido de demissão, de iniciativa do(a) empregado(a)','cumprido_ou_descontado',0,null,true,1),
('sem_justa_causa','Dispensa sem justa causa','Dispensa sem justa causa','dispensa sem justa causa, de iniciativa do empregador','indenizado',40,null,true,2),
('justa_causa','Dispensa por justa causa','Dispensa por justa causa','dispensa por justa causa','nao_se_aplica',0,null,true,3),
('acordo_484a','Rescisão por acordo','Extinção por acordo entre as partes','acordo entre empregado(a) e empregador','metade_indenizado',20,null,true,4),
('termino_experiencia','Término do contrato de experiência','Término do contrato de experiência','término do prazo do contrato de experiência','nao_se_aplica',0,null,true,5),
('antecipada_experiencia_empregador','Rescisão antecipada da experiência pelo empregador','Rescisão antecipada do contrato de experiência pelo empregador','rescisão antecipada do contrato de experiência, por iniciativa do empregador','nao_se_aplica',40,null,true,6),
('antecipada_experiencia_empregado','Rescisão antecipada da experiência pelo empregado','Rescisão antecipada do contrato de experiência pelo(a) empregado(a)','rescisão antecipada do contrato de experiência, por iniciativa do(a) empregado(a)','nao_se_aplica',0,null,true,7),
('rescisao_indireta','Rescisão indireta','Rescisão indireta','rescisão indireta','indenizado',40,null,true,8),
('culpa_reciproca','Culpa recíproca','Rescisão por culpa recíproca','culpa recíproca','metade_indenizado',20,null,true,9),
('falecimento','Falecimento do empregado','Extinção por falecimento do(a) empregado(a)','falecimento do(a) empregado(a)','nao_se_aplica',0,'Eu, {empregado}, na qualidade de dependente habilitado(a)/sucessor(a), declaro ter recebido de {empregador} a importância líquida de {valor} ({extenso}), referente às verbas rescisórias discriminadas neste termo, decorrentes da extinção do contrato de trabalho por {motivo}.',true,10)
on conflict (codigo) do nothing;