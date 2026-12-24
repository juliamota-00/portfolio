# Contexto do projeto (para continuar em outra conversa)

Site pessoal da Júlia Mota: portfólio + painel pessoal de finanças e rotina.
Cole este arquivo (ou o link do repositório) numa conversa nova para retomar de onde parou.

## Onde está cada coisa
- **Site:** https://juliamota.vercel.app (o endereço antigo `portfolio-three-theta-n8d0x0gnu9.vercel.app` redireciona para ele)
- **Código:** GitHub `juliamota-00/portfolio`. A Vercel publica sozinha a cada commit na `main`.
- **Vercel:** time `portifolio-63e1`, projeto `portfolio`.
- **Banco de dados:** Supabase (integração da Vercel, região São Paulo/gru1, plano grátis). Tabela `public.docs (user_id, id, data jsonb, updated_at)` com RLS: cada pessoa só lê e grava as próprias linhas.

## Páginas
| Caminho | O que é |
|---|---|
| `/` (`index.html`) | Perfil profissional: projetos, estudos, qualificações e notícias, nessa ordem. A trajetória fica só no currículo em PDF (pedido da Ju). |
| `/operacoes/` | Importação: três modalidades, tributos, exemplo de custo, benefícios (TTD, Fundap, ex-tarifário, REIDI…) e termos explicados. Regras revisadas em 12/2026. |
| `/reforma/` | Cronograma da reforma, impactos e notícias. Datas e alíquotas são texto fixo (também em `/operacoes/`). Em 24/12/2026: início da cobrança em 1º/3/2027 (acordo homologado no STF, ADIs 8.053 e 8.071, falta o Plenário); se mudar, corrigir as duas páginas em PT e EN. |
| `/servicos/` | Serviços para empresas, MEI e pessoa física (saiu da página inicial; `/#servicos` redireciona para cá). Botão na abertura, no menu e no rodapé. |
| `/entrar/` | Login (Supabase Auth). "Primeiro acesso" chama `/api/setup`. |
| `/painel/` | Painel pessoal (um único `painel/index.html`). |
| `/painel/?demo=1` | Demonstração pública com dados inventados (`painel/demo.js`), sem login, nada é salvo. |

Páginas públicas usam `site.css` e `site.js`. Português no HTML e inglês no atributo `data-en` do mesmo elemento: ao mudar um texto, mudar os dois. Link direto em inglês: `?lang=en`.

## Como o painel guarda dados
`painel/supa.js` imita a interface `window.claude.use('db' | 'user' | 'downloads')` gravando no Supabase.
Documentos principais por usuária:
- `jm_financas_v2`: estado inteiro (lançamentos, notas, eventos, ciclo, caixa, orçamento, metas, regras aprendidas, salário, assinaturas, treino…)
- `banco-dados`, `pluggy-itens`: dados dos bancos (Pluggy)
- `strava-corridas`, `strava-tokens`: Strava
- `google-agenda`, `google-agenda-link`: Google Agenda (eventos trazidos e o endereço secreto)
- `marm-*`, `cfg-marm`, `cfg-marm-compras`, `hab-*`: marmitas e hábitos
- Arquivos (aba Arquivos, `painel/arquivos.js`): fotos, prints e PDFs no Supabase Storage, balde privado `arquivos`, pasta `<user_id>/` por pessoa (regras de acesso em `storage.objects`). Até 50 MB por arquivo; plano grátis tem 1 GB no total. Ponte em `supa.js` (`window.arquivosDoPainel`).

## Rotas do servidor (`/api`, Vercel Functions)
- `api/config.js`: entrega URL e chave pública do Supabase
- `api/setup.js`: cria a tabela e a conta da dona (só enquanto não há usuários)
- `api/pluggy/token.js`, `api/pluggy/sync.js`: Open Finance via Pluggy (MeuPluggy). Sync diário às 10h UTC (`vercel.json`).
- `api/agenda.js` (+ `api/_agenda.js`): Google Agenda (endereço secreto iCal) e Calendário da Apple (link de calendário público do iCloud), só leitura, até 5 links. Guarda os links em `google-agenda-link` e os eventos (90 dias para trás, 400 para frente) em `google-agenda`; o painel atualiza ao abrir se passou de 20 min.
- `api/agenda-feed.js`: caminho inverso. Publica os compromissos do painel como agenda .ics (`/api/agenda-feed?k=<chave>`) que o Google (Adicionar pelo URL) e o iPhone (Calendário por assinatura) assinam. Chave no doc `agenda-feed`; "Trocar link" invalida a antiga.
- Feriados nacionais, de SP e da cidade de SP são calculados no próprio painel (`feriadosAno`), sem banco.
- `api/strava/conectar.js`, `retorno.js`, `sync.js`, `sair.js`: Strava (falta configurar, ver abaixo)

## Variáveis de ambiente na Vercel (nunca colar os valores em conversa)
- Supabase: injetadas pela integração (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `POSTGRES_URL`…)
- Pluggy: `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`
- Strava (ainda não criadas): `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`

## Funcionalidades do painel
Visão Geral (resumo inteligente, agenda, tarefas, pomodoro) · Arquivos (pastinha tipo Drive) · Finanças: Resumo, Caixa e contas (saldo dos bancos, fatura por cartão, entradas previstas, salário líquido 2026 com INSS/IRRF e Lei 15.270), Lançamentos (origem, ações em lote, regras aprendidas), Orçamento (limites e metas), Assinaturas (recorrentes e aumentos), Imposto de Renda (deduções saúde/educação/PGBL), Bancos · Anotações · Calendário (contas a pagar, ciclo) · Marmitas (cardápio e lista de compras) · Treinos (academia/Wellhub, Strava, hábitos) · ⚙ Configurações (regras aprendidas, nomes próprios para transferências, backup/exportação).

## Decisões já tomadas
- VR/VA não é controlado no painel (só o desconto de 10% entra no cálculo do salário líquido).
- Transferências entre contas próprias e pagamento de fatura não são lançados: o painel marca como ignorados sozinho (`bancoVistos[id] = 'a'`).
- Reembolso (alguém devolve parte de um gasto) não é renda: vira lançamento `tipo: 'saida'` com `val` negativo e `reembolso: true`, na categoria do gasto (ex.: Alimentação › Doces). Pix recebido de quem divide o casal (Configurações, padrão Henrique Domingues) vira categoria "Reembolso do casal" com `casal: true`; gasto do casal que ele pagou entra só com a metade dela, `casal: true, pagoParceiro: true`, e é descontado do que ele deve; o Resumo e a planilha mostram parte dele (metade dos gastos casal), quanto mandou e quanto falta.
- Cartão sem data de fechamento no Pluggy (Santander): fechamento = vencimento − 4 dias; crédito de "parcelar saldo da fatura" fica fora da soma. Parcelas futuras: o Pluggy manda as parcelas com a data da compra; a última conhecida de cada compra (descrição + total de parcelas) conta como já cobrada na última fatura fechada, e as seguintes entram uma por fatura (conferido com o app do Santander: jan–abr/2027); compra com estorno ("EST …"/"estorno" de mesmo valor) sai da previsão. As faturas seguintes aparecem como "só as parcelas já compradas".
- Categorias: Moradia = contas da casa (CDHU, condomínio, luz, água, gás); Casa = compras para dentro de casa; também Pets, Roupas e acessórios, Beleza e cuidados, Presentes.
- Portfólio: cargos em português; dados fictícios na prévia da Central ADM/Financeiro (4 empresas, Bling + Mercado Pago); certificados e CV completos ficam no LinkedIn, não no site.

## Regras para continuar
- Toda funcionalidade nova do painel deve ganhar um exemplo em `painel/demo.js`, para a demonstração pública (`/painel/?demo=1`) ficar completa.
- Domínio atual: https://juliamota.vercel.app · LinkedIn: linkedin.com/in/juliamota-fiscal · currículo público sem telefone em `curriculo-julia-mota.pdf`.
- Repositório privado com o código da Central ADM/Financeiro: `juliamota-00/central-adm`.

## Pendências e ideias
- Strava: criar app em strava.com/settings/api (callback domain `juliamota.vercel.app`), pôr as variáveis na Vercel e fazer Redeploy.
- Reconectar Nubank e Itaú no MeuPluggy marcando **cartão de crédito** (só o cartão Santander veio).
- Feito: LHV 10/2026 – 11/2026; Comexport (Analista Fiscal Pleno, Área de Parametrização, desde 11/2026) no topo da trajetória.
- Feito: site preparado para o Google (título "Contadora em São Paulo", dados estruturados Person/ProfilePage no `<head>`, `robots.txt`, `sitemap.xml`), faixa "Reforma tributária · o que eu faço" na home, benefícios fiscais em /operacoes/#beneficios, paleta azul-marinho nas páginas públicas e foto nova.
- Falta: cadastrar o site no Google Search Console (precisa da conta Google da Júlia) e alinhar LinkedIn/Instagram com o mesmo texto e foto.
- Feito: código da Central ADM/Financeiro guardado no repositório privado `juliamota-00/central-adm` (sem chaves e sem o migracao.sql com dados da LHV; e-mails trocados por modelos). Instruções de instalação no LEIAME.md de lá.
- Feito: página /operacoes/ (importação direta, conta e ordem, encomenda, comparativo e reforma na importação) e guia de estudo em estudos/guia-de-bolso-importacao.pdf (não linkado no site). Painel: Anotações › Folhas (página A4 editável, marca-texto, imprimir); modelo pronto "Guia de bolso · importação" em painel/modelos/.
- Feito: página /reforma/ (cronograma, impactos e notícias automáticas via /api/noticias, Google Notícias com cache de 6 h); reforma tributária no topo das competências e no CV.
- Feito: média mensal por categoria no Orçamento; currículo em PDF sem telefone (`curriculo-julia-mota.pdf`, gerado a partir do CV, cargos em português). Decidido: sem logos das empresas.
- Futuro: abrir o app para amigas (cada uma com a própria conta; o RLS já separa os dados).
