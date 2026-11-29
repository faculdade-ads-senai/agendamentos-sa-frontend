# Agenda SA — frontend

React, Vite e Tailwind existentes, com Google OIDC gerenciado pelo backend e sessão HTTP.

Decisão de produto de 28/11/2026: o PWA exclusivo do paciente substitui integralmente Capacitor/APK, reutilizando este projeto e a API existente. Implementado em `/app/`, com manifesto, ícones, instalação conforme suporte do navegador e service worker de arquivos estáticos. ADMIN/MEDICO continuam no painel, e o acesso web atual do paciente é preservado. A publicação HTTPS e o aceite com Google/dispositivos reais permanecem pendentes, conforme os [requisitos vigentes](../agendamentos-sa-docs/requisitos/REQUISITOS.md) e o [FE-01M revisado](../agendamentos-sa-docs/organizacao/BACKLOG.md#fe-01m).

Consulte o [guia de execução e Google Cloud](../agendamentos-sa-docs/api/INTEGRACAO-OAUTH.md), a [matriz de conformidade](../agendamentos-sa-docs/api/CONFORMIDADE.md) e o [OpenAPI](../agendamentos-sa-docs/api/openapi.yaml).

Copie `.env.example` para `.env.local`, configure `VITE_API_BASE_URL` (origem do backend, sem `/api/v1`) e mantenha `VITE_USE_MOCK=false` para a integração real. Execute `npm ci` e `npm run dev`; build com `npm run build`. Testes unitários: `npm test`; navegador: `npm run test:e2e` (Chromium ou `PLAYWRIGHT_CHANNEL=msedge`).

Somente `VITE_USE_MOCK=true` ativa a demonstração, em memória e sem Google. Recarregar reinicia os dados simulados. Nenhuma falha da API real ativa mocks automaticamente.

Cadastro completo dos três perfis e edição própria de contatos: [contrato 1.5.0](../agendamentos-sa-docs/api/DADOS-PESSOAIS.md). As chaves criptográficas pertencem somente ao backend; nenhuma variável VITE contém chave.

## PWA do paciente

- O paciente encontra o acesso ao aplicativo no painel e pode abrir `/app/`. A entrada consulta a sessão existente; ADMIN/MEDICO recebem orientação de abrir o painel web ou sair. Instalar um atalho não concede permissão e a autorização da API continua no backend.
- O login continua navegando para `/oauth2/authorization/google`, e o Calendar usa seu consentimento separado. Antes dessas navegações, `/app/` grava somente um timestamp em sessionStorage, válido por 15 minutos. Ao retornar para a raiz na mesma aba, o bootstrap consome o marcador e encaminha para `/app/`, copiando apenas `auth_error`/`google_agenda`. Não são persistidos usuário, token, identificador de sessão, link de convite ou destino arbitrário.
- Se sessionStorage estiver indisponível, a aba for encerrada ou o navegador abrir o retorno em outro contexto, o destino original do backend permanece funcional no painel. O paciente pode abrir `/app/` novamente; cookies/continuidade entre contextos devem ser validados no dispositivo real. Não se presume compartilhamento de sessão entre navegador e aplicativo instalado.
- O manifesto existe apenas na entrada do paciente. O service worker é gerado pelo build em `/app/sw.js`, com escopo `/app/`, e não é registrado no desenvolvimento. O painel raiz não é controlado por ele. O cache inclui somente o HTML estático do aplicativo, assets versionados, manifesto e ícones; a API, escritas, origens externas, URLs com query, login e convites não são interceptados ou armazenados.
- Depois de um primeiro acesso online com o worker ativo, abrir/recarregar `/app/` offline apresenta o bloqueio genérico, sem consultar a sessão ou exibir dados protegidos. Ao reconectar, a sessão é conferida antes de liberar a interface. A disponibilidade do formulário é atualizada e um horário selecionado indisponível é removido, sem reenviar escritas. Páginas com formulário modal aberto adiam sua atualização até o fechamento, preservando os campos em preenchimento.
- Novas versões aguardam a ação Atualizar aplicativo. A atualização é recusada enquanto há escrita HTTP pendente, modal/formulário alterado ou outra janela do aplicativo aberta. Conclua a operação e volte ao Início antes de atualizar.

`npm run build` gera painel e aplicativo no mesmo `dist/`, sem dependência PWA adicional. Para conferir localmente, use `npm run preview` e abra `/app/`; localhost é aceito pelos navegadores para desenvolvimento. Para regenerar os PNGs do símbolo SVG existente, execute `node scripts/generate-pwa-icons.mjs` com Edge instalado (ou defina `PLAYWRIGHT_CHANNEL`).

### Publicação

O deploy Render/Vercel/Neon está preparado em `vercel.json` e `scripts/build-vercel.mjs`, com roteiro e variáveis em [AMBIENTES.md](../agendamentos-sa-docs/banco-de-dados/AMBIENTES.md#publicação-render-vercel-e-neon). Defina `BACKEND_ORIGIN` com a URL HTTPS real da API no Render e execute `npm run build:vercel`. O script gera `.vercel/output/` v3 com estáticos e regras de proxy/cache; na Vercel, respeite o preset Other e o build definidos pelo arquivo, sem trocar a saída por `dist/`. O build `npm run build` continua disponível para hospedagens estáticas com proxy próprio.

Em hospedagens estáticas com proxy próprio, publique **todo** o `dist/` em HTTPS, preservando `/assets/` e `/app/`. Sirva `/app/` a partir de `app/index.html`, `/app/sw.js` como JavaScript com `Cache-Control: no-cache` e o manifesto como `application/manifest+json`. O HTML também deve exigir revalidação; somente assets com hash podem receber cache imutável. Mantenha arquivos versionados antigos disponíveis durante a troca de versão, até os clientes atualizarem. Nunca use fallback HTML para um asset ou endpoint da API.

Se a Vercel informar `Missing script: "build:vercel"`, confira o commit clonado no log: ele precisa conter este `package.json`, `vercel.json` e os scripts de publicação. Crie um deployment do commit mais recente da branch `main`; repetir o deployment antigo mantém o código antigo. A próxima etapa exige `BACKEND_ORIGIN` configurada com a origem HTTPS real da API no ambiente Production.

Prefira frontend e backend na mesma origem com `VITE_API_BASE_URL` vazia e proxy explícito para `/api`, `/oauth2`, `/login/oauth2` e `/convite`, conforme o guia OAuth. O proxy de desenvolvimento do Vite não é publicado. Mantenha `FRONTEND_URL` no painel raiz, os callbacks Google existentes e os cookies seguros/CORS autorizados. Não troque o cliente OAuth por um cliente Android.

### Matriz de validação

| Ambiente | Resultado e limite |
|---|---|
| Edge 158.0.4370.45/Chromium no Windows, build de produção, origem local | Manifesto/ícones e critérios de instalação verificados por CDP em perfil temporário normal; worker, cache, acesso por perfil, retorno OAuth simulado, logout, reconexão e atualizações testados. Não instala aplicativo no sistema operacional. |
| Viewport móvel de 390 × 844 no mesmo navegador | Interface conferida sem rolagem horizontal; não equivale a teste em aparelho físico. |
| Android/navegador real e iPhone/Safari real | Aceite pendente; registrar versões e suporte efetivamente observado, sem presumir instalação universal. |
| Domínio HTTPS com Google real | Aceite pendente de publicação/configuração; verificar convites, login, cookies, retorno ao aplicativo e consentimento Calendar nos contextos reais. |

`npm run test:pwa` reconstrói o frontend com API da mesma origem e usa somente servidor local de teste/dados fictícios. O servidor em `test/pwa/server.mjs` não integra o build publicado. `Page.getInstallabilityErrors` é conferido fora do modo anônimo; resultados reais do Google não são inferidos dos redirecionamentos simulados. Referências: [instalação PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) e [limitações do modo instalado](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Create_a_standalone_app).

## Cobertura da API 1.6.1

O mapeamento inicial encontrou transporte único em `src/http.js`, serviços em `src/api.jsx`, navegação por hash e componentes compartilhados em `src/components`. O transporte existente envia cookies, prepara CSRF em memória, renova somente `csrf_invalid` uma vez, trata 204 e oculta HTML/erros internos. Login, bootstrap, logout e expiração foram mantidos.

Já existiam CRUD administrativo de usuários, dados pessoais, edição própria, emissão de convites, listagem/edição de médicos, agenda semanal, bloqueios, disponibilidade, reserva, consultas próprias/administrativas, cancelamento/reagendamento e notificações internas.

Lacunas cobertas nesta entrega:

- Serviços e telas para consulta de médico por ID, agenda semanal de leitura e consulta por ID; conclusão manual após o fim.
- Histórico/revogação de convites com emissão existente e link mantido somente em memória.
- Google Agenda opcional na tela Agenda do paciente: conexão, retorno seguro, reconexão, desconexão e sincronização de consultas com falha. Novas consultas sincronizam automaticamente; não há importação retroativa. O endereço antigo da integração encaminha para a Agenda.
- A recuperação administrativa da Outbox não é exposta no painel. O processamento interno do backend permanece independente da interface.
- Cadastro médico completo atômico, vínculo exclusivo de usuário MEDICO ativo sem ficha e primeiro vínculo de médico legado.
- Filtros documentados para médicos e consultas. Filtros administrativos não são enviados às consultas próprias; `perfil`/`busca` de usuários permanecem planejados e não são enviados.
- Serviço opcional `GET /auth/status`, sem adicionar consulta ao fluxo de autenticação existente. Callbacks OAuth e abertura de convite continuam gerenciados pelo backend.

As novas páginas reutilizam o layout, formulários, feedback e modal existentes. Perfis não autorizados não montam os novos módulos protegidos. O backend mantém a autorização definitiva por proprietário.

Históricos de consultas e convites mostram ação, responsável e data fornecidos pelo servidor. A migração V12 registra autoria das novas revogações; registros antigos sem autoria permanecem identificados como não registrados. O sino mostra a quantidade total de notificações não lidas, atualizada após leitura, a cada 30 segundos e ao voltar à janela. Apenas contagens e dados em memória são usados.

## Homes por perfil

O paciente encontra a próxima consulta, busca local por médico/especialidade, atalhos das especialidades disponíveis, histórico recente e agendamento com médico já selecionado. A opção Atendimento hoje consulta a disponibilidade real do profissional escolhido. Agendar novamente reutiliza o cadastro do médico, sem classificar a consulta como retorno clínico.

O médico vê as consultas do dia em America/Sao_Paulo, contagens por status, pacientes distintos em consultas não canceladas, próximo paciente e avisos não lidos de alteração/cancelamento. Cancelamento e conclusão usam as operações existentes e seus prazos. Uma consulta passada ainda AGENDADA continua com esse estado; nenhuma falta ou presença é deduzida.

As homes reutilizam os serviços atuais e não acrescentam prontuários, convênios, triagem por sintoma, modalidades, presença, encaixes ou permissão médica para bloquear horários. ADMIN e autenticação mantêm os fluxos existentes.

## Validação local

Quando o navegador informa que está offline, um bloqueio global impede interação com telas, formulários e modais, inclusive a caixa de entrada. A conexão é observada pelos eventos online/offline, foco e visibilidade; o botão Verificar conexão consulta novamente esse estado. Formulários já abertos permanecem em memória. Ao reconectar, o acesso volta sem recarregar a página, reiniciar o login ou reenviar escritas. Se a interface carregar já offline, a consulta inicial da sessão aguarda a conexão.

Esse estado do navegador não comprova acesso à internet nem disponibilidade da API. Falhas de rede e indisponibilidade do servidor continuam usando o tratamento existente. No painel, o bloqueio exige que os arquivos da interface já tenham carregado. Em `/app/`, o service worker permite carregar a interface genérica offline depois do primeiro acesso online. Não há cache de dados pessoais ou fila de operações.

`npm run typecheck` verifica os contratos TypeScript, as assinaturas dos novos serviços e os módulos JS marcados com `@ts-check`; o projeto existente permanece JSX. `npm run lint` verifica JavaScript/JSX, sem exigir limpeza de declarações legadas não utilizadas. Execute também `npm test`, `npm run build` e `npm run test:e2e`.

Os testes de navegador usam dados fictícios e interceptação HTTP, sem credenciais Google nem escrita em banco real. A validação externa do consentimento Google continua dependente do backend configurado.

Resultado registrado em 28/11/2026: build, typecheck e lint aprovados; 18 testes unitários, 53 testes de regressão de navegador e 16 testes PWA sobre o build de produção aprovados (87 testes no total). A suíte PWA usa servidor local com dados fictícios e não publica a aplicação. Os critérios de instalação foram conferidos em perfil temporário normal do Edge; a revisão móvel usou viewport de teste, sem declarar aceite em aparelho físico.

A entrega inclui módulos REST faltantes, homes por perfil, responsáveis nos históricos, contador de notificações, Google Agenda dentro da Agenda e PWA exclusivo de PACIENTE. Arquivos e roteiro de publicação em Render/Vercel/Neon estão preparados; criação dos serviços, URLs reais, publicação HTTPS e aceite com Google/dispositivos reais continuam pendentes. `npm run test:deploy` verifica as regras geradas com dados fictícios e emulação HTTP local, incluindo cookies, CSRF, redirecionamentos, status e cache. Os artefatos de teste ficam em `test-results/deployment-build/`; o teste não cria um pacote publicável em `.vercel/output/`.

Correção posterior de convites: a confirmação de emissão na listagem e no histórico agora usa o modal da aplicação, com identificação do destinatário e aviso de revogação limitado ao mesmo usuário. Isso permite continuar emitindo para outras pessoas quando o navegador suprime confirmações nativas. As chamadas HTTP, o fluxo de login e a regra do backend permanecem os mesmos. A regressão cobre emissão sequencial para dois usuários, cancelamento e erro com nova tentativa explícita nas duas telas, usando dados fictícios e confirmações nativas desativadas.

Validação dessa correção: build, typecheck e lint aprovados; 18 testes unitários e 58 de navegador aprovados, incluindo os cinco novos casos de convites. A suíte de navegador usa respostas HTTP simuladas e não emite convites em produção.
