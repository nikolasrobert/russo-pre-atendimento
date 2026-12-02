# Russo · Pré-atendimento para tatuadores

O cliente preenche uma ficha no celular. O tatuador recebe o pedido completo, com nota de prioridade, num quadro do Trello e no WhatsApp, e a agenda se organiza sozinha conforme ele move os cards.

**[Site no ar](https://russo-pre-atendimento-demo.netlify.app/)** · **[Painel do tatuador](https://russo-pre-atendimento-demo.netlify.app/painel)** · **[Vídeo de 1 min 20 s](https://drive.google.com/file/d/1THR1DOPHn6KhBULiAZbRsWDpqsSDVnkg/view)** · **[Documento da entrega (PDF)](docs/documento-da-entrega.pdf)**

| A ficha no celular | O quadro do tatuador | O painel |
| --- | --- | --- |
| ![Ficha de ideia no celular](docs/img/ficha-2-ideia.jpg) | ![Quadro Atendimento · Russo no Trello](docs/img/trello.jpg) | ![Lista de fichas no painel](docs/img/painel-lista.jpg) |

O cliente real é o tatuador Vinicius Russo ([@russo.tattooer](https://instagram.com/russo.tattooer)), que atende em Vitória e Vila Velha (ES). Este repositório é o trabalho de Desenvolvimento Web do IFES, Sistemas de Informação, construído em cima da ficha dele. A persona é o tatuador que não quer ser atendente.

## Como avaliar em 5 minutos

1. **Faça o fluxo do cliente.** Abra o [site](https://russo-pre-atendimento-demo.netlify.app/) no celular e preencha a ficha (uns 3 minutos, qualquer foto serve). Ela é gravada no banco, ganha uma nota e vira um card no Trello.
2. **Entre no painel.** Abra [/painel](https://russo-pre-atendimento-demo.netlify.app/painel). O login de avaliação foi enviado junto com a entrega no AVA. Ele não fica aqui porque o repositório é público.
3. **Leia o código.** Uma ficha começa em [`netlify/functions/ficha.mjs`](netlify/functions/ficha.mjs). O painel em MVC está em [`netlify/lib/painel/`](netlify/lib/painel/) e o banco em [`supabase/migrations/`](supabase/migrations/).
4. **Rode os testes.** Com Node.js 20 ou mais novo, sem instalar nada:

```bash
git clone https://github.com/nikolasrobert/russo-pre-atendimento.git
cd russo-pre-atendimento
npm test            # 48 testes: ficha, painel, Trello, sessões, resumo e n8n
```

## Como funciona

1. O cliente abre a ficha pelo link da bio e responde uma pergunta por tela: ideia, local do corpo, tamanho, faixa de investimento, prazo e fotos.
2. A função `ficha` valida tudo no servidor, calcula a nota (quente, morna ou fria) e **grava primeiro no Supabase**, com as fotos num bucket privado. Só depois fala com os serviços de fora. Se o Trello ou o WhatsApp falharem, nada se perde.
3. Vira um card em **Novas** no Trello, com etiqueta e nota. Se a ficha é quente, o n8n manda o aviso no WhatsApp do tatuador na hora.
4. Daí em diante **o quadro manda**: mover o card muda o status no banco. Em **Agendado** com data, nasce a sessão na agenda. Se o horário já está ocupado, ela não é marcada e o card recebe um comentário.
5. Todo dia às 9h sai um resumo no WhatsApp: quem está esperando resposta, as sessões do dia e os orçamentos parados.

```mermaid
flowchart LR
  C[Cliente no celular] -->|POST /api/ficha| F[Função ficha]
  F -->|1. valida, pontua e grava| DB[(Supabase)]
  F -->|fotos| ST[(Storage privado)]
  F -->|2. card em Novas| T[Trello]
  F -->|3. aviso| N[n8n] --> W[WhatsApp do tatuador]
  T -->|webhook: card movido| TW[Função trello] -->|status e sessão| DB
  R[Função resumo 9h] -->|lê pendências| DB
  R --> N
  P[Painel /painel] <-->|CRUD| DB
```

O fluxo completo, com prints dos dois lados, está no [documento da entrega](docs/documento-da-entrega.pdf).

## Tecnologias

| Parte | Tecnologia |
| --- | --- |
| Ficha pública (View) | HTML, CSS e JavaScript puros, mobile-first |
| Painel do tatuador (View) | HTML gerado no servidor com Bootstrap 5.3 (CDN) |
| API (Controller) | Netlify Functions em Node.js 20, **sem nenhuma dependência externa** |
| Banco e fotos (Model) | Supabase: Postgres, Storage privado e regras de acesso por linha (RLS) |
| Quadro de atendimento | Trello: API REST e webhook |
| Aviso | n8n + WhatsApp (Cloud API da Meta ou Evolution API) |
| Testes | Test runner do próprio Node (`node --test`) |

O projeto inteiro é em JavaScript, no navegador e no servidor. A única outra linguagem é o SQL do banco.

## Estrutura (MVC)

```
site/                    View da ficha do cliente; site/assets/ tem o CSS e o JS do painel
netlify/functions/       Pontos de entrada (Controller): ficha, arquivo, trello, resumo e painel
netlify/lib/ficha/       Recebe a ficha: tradução das respostas, honeypot e gravação
netlify/lib/painel/      Painel em MVC: app.mjs (controller), models/, views/, stores/, validacao, seguranca e pontuacao
netlify/lib/             Clientes do Supabase e do Trello, quadro (status e sessões), resumo e avisos
supabase/                Model: tabelas, regras de acesso e dados de exemplo
n8n/                     Fluxo que recebe os avisos e manda no WhatsApp
whatsapp/                Modelos de mensagem para aprovar na Meta
scripts/                 Criar o quadro e o webhook no Trello, gerar hash de senha
docs/                    Documento da entrega, análise, modelo de dados, backlog, cronograma e deploy
referencia/              Regras de pontuação e o fluxo antigo com o Notion
tests/                   Testes automatizados (node --test)
```

| Camada | O que é | Onde |
| --- | --- | --- |
| Model | O banco, as regras dos dados e o acesso a eles | `supabase/migrations/`, `netlify/lib/painel/models/` e `stores/` |
| View | A ficha do cliente e as telas do painel | `site/index.html`, `netlify/lib/painel/views/` |
| Controller | Recebe a requisição, valida, chama o model e escolhe a view | `netlify/functions/`, `netlify/lib/painel/app.mjs` |

## Rotas

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/` | Abre a ficha |
| POST | `/api/ficha` | Valida, pontua, grava no Supabase, sobe as fotos, cria o card e pede o aviso |
| GET | `/arquivo/:ficha/:foto` | Redireciona para um link assinado de 5 minutos da foto |
| HEAD, POST | `/api/trello` | Webhook do Trello: card movido atualiza o status; "Agendado" com data cria a sessão |
| CRON | todo dia às 9h (12h UTC) | Função `resumo`: pendências do dia para o WhatsApp |
| POST | `/webhook/russo-avisos` (no n8n) | Recebe o aviso e manda no WhatsApp |

### Rotas do painel (todas pedem login; todo POST pede o token CSRF)

| Método | Rota | O que faz |
| --- | --- | --- |
| GET, POST | `/painel/entrar` | Login |
| POST | `/painel/sair` | Encerra a sessão |
| GET | `/painel` | Lista as fichas, com busca e filtros por status, temperatura e região |
| GET | `/painel/fichas/nova` | Formulário de nova ficha |
| POST | `/painel/fichas` | Cria a ficha (Create) |
| GET | `/painel/fichas/:id` | Mostra a ficha, a sessão marcada e o link do card (Read) |
| GET | `/painel/fichas/:id/editar` | Formulário de edição |
| POST | `/painel/fichas/:id` | Salva a edição (Update) |
| GET, POST | `/painel/fichas/:id/excluir` | Confirma e exclui (Delete) |

## Segurança

- **Validação no servidor**, com mensagens em português, com a mesma regra para a ficha pública e para o painel (`netlify/lib/painel/validacao.mjs`). O banco repete as regras principais como última barreira.
- **CSRF** no painel: token num cookie `HttpOnly` + `SameSite=Strict` e no formulário. POST sem o token certo recebe 403.
- **`esc()`** em todo valor do banco ou do usuário antes de ir para o HTML, e **CSP** sem script inline no painel.
- **Senha** guardada só como hash scrypt. A sessão fica em cookie assinado com HMAC, `HttpOnly`, `Secure`, por 8 horas.
- **Webhook do Trello** só é aceito com a assinatura HMAC do Trello conferida.
- **Fotos** num bucket privado; só abrem por link assinado de 5 minutos.
- **RLS**: cada estúdio só enxerga os próprios dados. Testado no banco real com um segundo estúdio.
- **Honeypot** na ficha: robô que preenche o campo escondido recebe "ok" e nada é gravado.
- **Chaves** só em variáveis de ambiente. A chave do Supabase e o token do Trello vão no cabeçalho, nunca na URL nem no navegador.

## Rodar localmente

Requisitos: Node.js 20 ou mais novo e o [Netlify CLI](https://docs.netlify.com/cli/get-started/). Não há `npm install`: o projeto não usa pacotes de fora.

```bash
npm test                  # 48 testes, sem rede e sem chaves
PAINEL_DEMO=1 netlify dev # ficha em http://localhost:8888 e painel em /painel com dados de exemplo
```

No modo demonstração, o login do painel local é `demo@painel.local` / `demo1234`. Os dados ficam em memória e não existe banco por trás.

Para ligar no Supabase, no Trello e no WhatsApp de verdade, as variáveis estão em [.env.example](.env.example) e o passo a passo em [docs/deploy.md](docs/deploy.md). Nenhuma chave vai para o Git.

## Integrantes

| Integrante | Frente |
| --- | --- |
| Caio Sperandio | Análise e negócio: persona, público, viabilidade e preço |
| Elson Ramos | Banco no Supabase: tabelas, regras de acesso e dados de exemplo |
| Álvaro de Vargas | Quadro no Trello: card, colunas e sincronização de status |
| Arthur de França | Sessões e resumo diário |
| Matheus de Oliveira Fragoso | Ficha pública, interface e testes no celular |
| Nikolas Robert | Arquitetura, funções do Netlify, painel, n8n, WhatsApp, deploy e design |

## Sprints

| Sprint | Data | Entrega |
| --- | --- | --- |
| 1 · Análise e planejamento | 22/10 | [docs/analise/sprint-1.md](docs/analise/sprint-1.md): problema, pesquisa, persona, público (com dados do ES), requisitos e MoSCoW |
| 2 · Negócio e base técnica | 27/10 | [docs/analise/sprint-2.md](docs/analise/sprint-2.md): viabilidade, preço, modelo de dados e arquitetura |
| 3 · Funcionalidades | 05/11 e 11/11 | Painel com CRUD, validação, Bootstrap, CSRF e `esc()` |
| 4 · Entrega final | 24/11 e 26/11 | Ficha no Supabase, Trello sincronizado, sessões, resumo, aviso e visual novo: [docs/entrega-final.md](docs/entrega-final.md) |

Mais documentação: [documento da entrega](docs/documento-da-entrega.pdf) · [modelo de dados](docs/modelo-de-dados.md) · [integrações](docs/integracoes.md) · [backlog](docs/backlog.md) · [cronograma](docs/cronograma.md) · [deploy](docs/deploy.md) · [análise em PDF](docs/analise/Analise-Sprints-1-e-2.pdf)

## Como contribuir

1. Crie uma branch por tarefa: `git checkout -b docs/testes-celular`.
2. Faça commits pequenos, em português: `docs(teste): ficha testada em 3 celulares`.
3. Abra um pull request e peça revisão de outra pessoa do grupo. Cada pull request ganha uma prévia no Netlify para testar no celular.
