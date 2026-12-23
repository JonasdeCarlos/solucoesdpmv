# Calculadora de Rescisão — verbas calculadas
- [x] Refazer verbas adicionais calculadas pela base atual em um único cálculo (tela, termo e memória), com cadeia de FGTS, totais e extenso; aviso de verba manual; trava antes do PDF; referência em horas e minutos; texto das férias sem "≥". Testes A–E e mais três passaram (28 no total da rescisão); troca de salário, trava, lista de divergências, recálculo e PDF conferidos com rede simulada.
- [x] Mesma regra nas demais telas: Recibo Avulso bloqueia emissão com verba calculada desatualizada (três testes; tela não conferida) e a memória em PDF avisa valor ajustado à mão em vez de conta falsa. Férias, Custo Mensal, Encargos e 13º já recalculam a cada alteração.
- [ ] Recalcular as rescisões finalizadas com divergência — decisão de quem fez o cálculo, em cada computador (o histórico fica no navegador).

# Bases habituais na rescisão
- [x] Discriminar salário e médias na base dos adicionais/reflexos em texto e PDF, sem alterar cálculos. Cópia, emissão e recarregamento conferidos com rede simulada; páginas da memória inspecionadas sem cortes ou sobreposições. Histórico reutiliza a mesma emissão; capa do montador e demonstrativo de valores não calculam bases. Nenhum documento já emitido alterado.
- [x] Corrigir o FGTS mensal que incluía médias não pagas no saldo e alinhar texto/PDF; conferir o PDF enviado (Dez/2026: base R$ 1.173,33, FGTS do período R$ 155,30, adicionais R$ 22,02). Vinte testes passaram; cálculo, edição, recálculo, recarregamento e PDF conferidos com rede simulada. Quadro corrigido inspecionado sem cortes ou sobreposições; nenhum cálculo real alterado.
- [x] Acrescentar escolha por verba entre pagamento no saldo e apenas composição da base, preservando cálculos anteriores.
- [x] Dezoito testes de cálculo, recálculo e dados dos documentos passaram; marcar, desmarcar, recarregar e pagamento proporcional conferidos na tela com rede e dados simulados. Nenhum cálculo real alterado.

# Verificação de Jornada
- [x] Atualizar a configuração antiga que oculta a jornada ficta sem apagar horários; reproduzido antes e conferido após a correção com rede simulada.
- [x] Corrigir replicação de pares completos e atualização dos dias replicados, preservar dias personalizados/inativos e oferecer botão explícito. Quinze testes passaram; digitação, botão e recarregamento conferidos na tela.
- [x] Considerar a jornada ficta na carga, saldo e enquadramento, demonstrando tempo de relógio e reduzido na tela, impressão e parecer.
- [x] Nove testes passaram; tela, impressão e PDF conferidos com dados fictícios e rede simulada (28:00 de relógio, 31:24 fictas). Duas páginas do PDF inspecionadas sem cortes ou sobreposições.
- [ ] Conferir com conta real — o Supabase externo não disponibilizou sessão autorizada; nenhum dado real foi alterado.

# Formulários de admissão
- [x] Corrigir entrada sem sessão e retorno após login; mensagens de sessão, autorização e senha distintas, quatro testes passaram e fluxo conferido com rede simulada.
- [ ] Validar senha do escritório com conta real — sessão indisponível no Supabase externo; senha não alterada.
- [x] Acrescentar marcação persistente de pré-admissão no cadastro e na ficha, com identificação na lista, sem apagar formulários ou respostas.
- [x] Conferir marcar, desmarcar, recarregar e falha ao salvar com dados simulados; quatro testes passaram e a identificação na lista foi conferida.
- [ ] Validar gravação com conta real — sessão indisponível no Supabase externo; nenhum formulário real foi criado, alterado ou apagado.

# Apuração de Ponto
- [x] Corrigir soma do segundo intervalo: batidas ordenadas cronologicamente em um único cálculo (tela, PDF, impressão, verbas e banco de horas), sem alterar os horários gravados; maior intervalo comparado ao mínimo; alerta "Batida incompleta" e conferência antes do fechamento. Oito casos da jornada 07:20 e os quatro meses do fechamento (11:56, 10:21, 24:26, 20:31) conferidos; 24 testes passaram; tela, PDF e recálculo de fechada conferidos com rede simulada.
- [ ] Administrador recalcular, uma a uma, as apurações fechadas listadas em "Apurações fechadas a recalcular" — depende da decisão do administrador na conta real.
- [x] Compactar o relatório mensal para uma página A4, incluindo ajuste automático compacto quando necessário. Download e conteúdo de impressão de 31 dias com quatro/seis marcações, todos os tipos de dia e intrajornada detalhada conferidos em uma página e inspecionados sem cortes com dados simulados; MacBook e conta real não disponíveis.
- [x] Alinhar PDF baixado ao estilo da impressão: identificação em duas colunas, tabela clara, cartões com cores e memória em blocos, sem alterar cálculo ou download. Downloads de quatro/seis marcações, opção de intrajornada e bloqueio de janela conferidos com rede simulada; oito testes passaram. PDF de 31 dias com faltas, folgas e noturno inspecionado sem cortes, com assinaturas na mesma página após ajuste de espaçamento; Safari e conta real não conferidos.
- [x] Acrescentar download direto do PDF sem janelas novas e corrigir a espera da impressão; avisar bloqueios também na folha em branco e banco de horas. Downloads com quatro/seis marcações e opção de intrajornada conferidos com rede simulada; oito testes passaram. PDF de 31 dias inspecionado, com assinaturas na mesma página após ajuste de espaçamento. Safari/MacBook e conta real não disponíveis para conferência.
- [x] Salvar cálculo completo no Supabase e permitir consulta de todos os cálculos por administradores, mantendo usuários isolados; políticas e permissões conferidas.
- [x] Conferir salvamento, reabertura, atualização, cópia e pesquisa na tela com dados simulados; seis testes passaram.
- [ ] Validar salvamento e acesso entre contas reais — sessão indisponível no Supabase externo; nenhum ponto real foi criado ou alterado.

# 13º Salário no Recibo Avulso
- [x] Oferecer período personalizado e identificar datas na tela, histórico e PDFs. Exemplo 26/04/2026 a 05/08/2026 conferido em 3/12; 45 testes passaram. Datas inválidas, download e duplicação após recarregar conferidos com rede simulada; nenhuma emissão real.
- [x] Escolher base bruta total ou desta parcela para FGTS; 53 testes passaram, valores com adiantamento conferidos na tela e PDF com dados simulados, sem cortes ou sobreposições.
- [x] Oferecer FGTS como provento opcional no recibo e no líquido, preservando o modo informativo e históricos anteriores; 51 testes passaram, tela e PDFs de emissão/reesmissão conferidos com dados simulados, sem cortes ou sobreposições.
- [x] Oferecer recibo + memória em um PDF e omitir tributos sem valor; emissão e reemissão conferidas no navegador com dados simulados, três páginas inspecionadas sem cortes ou sobreposições.
- [x] Destacar preenchimento na hora sem cadastro; emissão manual e download conferidos na tela com dados e salvamento simulados.
- [x] Calcular INSS somente quando indicado, desmarcado nos novos recibos; preservar recibos anteriores. Opção conferida na tela e 42 testes passaram.
- [x] Criar cálculo de avos, médias, parcelas e complemento com impostos parametrizados; 38 testes passaram incluindo compatibilidade dos módulos existentes.
- [x] Incluir formulário, resumo, histórico protegido e preenchimento pelos cadastros existentes; retirar permissões anônimas herdadas da nova tabela.
- [x] Reutilizar recibo PDF e emitir memória separada; conferir PDFs e fluxo de emissão, histórico, reemissão e duplicação com dados simulados, em computador e celular.
- [ ] Validar emissão e histórico com conta real — sessão indisponível no Supabase externo; não foram criados recibos reais.

# Solicitação de ASO
- [x] Corrigir a data de nascimento lida no formato brasileiro antes de salvar a solicitação; seis testes do módulo e três testes da função passaram.
- [x] Manter os dados do documento preenchidos por usuário até a emissão, sem armazenar os arquivos no navegador; restauração, isolamento e limpeza testados.
- [x] Corrigir logo indisponível usando a logo institucional local e incorporar a imagem antes de gerar o PDF.
- [x] Incluir data opcional do exame no formulário e uma linha destacada no encaminhamento/PDF, legível também em preto e branco.
- [x] Criar solicitações de ASO com empresas, documentos protegidos, extração por IA, validação de CBO e emissão em PDF.
- [x] Validar regras e autorização: quatro testes do módulo e oito testes das funções passaram; acessos inválidos retornaram 401.
- [x] Conferir o modelo A4 real e gerar PDF de teste com exatamente uma página, sem erros de execução e sem gravar dados.
- [ ] Validar leitura real de documento e emissão autenticada — sessão interna indisponível no Supabase externo; nenhum documento real foi enviado.

# Taxa de Serviço
- [x] Corrigir a edição da competência no rascunho para atualizar o registro, campo, relatórios e exportação sem perder os lançamentos; dez testes passaram.

# Acesso restrito e consumo de IA
- [x] Permitir convite com acesso exclusivo à Apuração de Ponto, protegido no servidor.
- [x] Registrar consultas e tokens de IA por usuário e exibir acompanhamento mensal em Usuários.
- [x] Testar permissões e consumo: três testes locais e seis testes de autorização passaram; OCR rejeitou sessão inválida.
- [x] Autorizar nataliacardoso.consultoriadp@gmail.com somente para ponto.
- [x] Concluir criação da conta em Usuários → Senha — conta confirmada em 01/12/2026.
- [x] Corrigir permissão ausente da Natalia e restaurar atribuição automática de permissões nos cadastros convidados.
- [ ] Validar login exclusivo e consulta real de IA — sessão autenticada indisponível no Supabase externo.

# Privacidade e segurança
- [x] Incluir PDF com texto na mensageria; cinco testes passaram e envio sem sessão retorna 401.
- [ ] Conferir entrega real de texto e PDF pelo Digisac — sessão interna indisponível no Supabase externo; nenhum envio a clientes foi realizado.
- [x] Corrigir barras diárias PEC na tela/PDF para representar as pessoas disponíveis no marco, separando demanda e déficit; sete testes passaram. Conferência autenticada permanece bloqueada pela sessão indisponível abaixo.
- [x] Criar link comercial PEC 5x2 com cadastro obrigatório, acesso individual e lista interna de contatos.
- [x] Testar cadastro comercial, persistência e bloqueio de consultas anônimas aos contatos e setores alheios; 21 testes passaram.
- [ ] Publicar o link comercial /pec-comercial — depende da publicação pelo proprietário.
- [ ] Validar lista comercial com sessão interna — sessão autenticada indisponível no Supabase externo.
- [x] Corrigir tela de senha nos links antigos de prêmios e preservar as mensagens de acesso; quatro testes e rejeição sem senha verificados.
- [ ] Validar abertura do prêmio após senha correta — senha de um link real indisponível; nenhuma senha foi alterada.
- [x] Bloquear indexação por buscadores na versão atualizada.
- [x] Verificar pedido de login nas telas internas.
- [x] Restringir dados internos e anexos a usuários autorizados; validar links externos nas funções de IA.
- [x] Revisar análise aprofundada e bloquear os acessos internos sem autorização identificados.
- [ ] Validar fluxos com sessão interna e links reais — acesso autenticado indisponível no Supabase externo.
- [ ] Ativar proteção contra senhas vazadas — exige configuração no Supabase externo pelo proprietário.
- [ ] Publicar as alterações de bloqueio de indexação e dos links antigos dos prêmios — depende da publicação pelo proprietário.
- [x] Puxar o motivo impresso do termo automaticamente do motivo da rescisão do passo 1; verificado no navegador com três motivos.
