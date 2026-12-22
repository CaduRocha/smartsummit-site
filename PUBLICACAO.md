# Smart Summit 2027 · Guia de publicação (passo a passo)

Este guia é para quem não é programador. Siga as partes **na ordem**. Cada parte diz onde clicar ou o que copiar.

O resultado final:

| Endereço | Página do canvas | Aparece no Google |
|---|---|---|
| `smartsummit.com.br/` | Home · Versão A (`Main.dc.html`) | Sim |
| `smartsummit.com.br/patrocine/` | Patrocine (`Patrocine.dc.html`) | Sim |
| `smartsummit.com.br/lp/` | Home · Versão B, teste A/B (`MainB.dc.html`) | Não, de propósito (página de campanha) |

E no backoffice do SmartSystem, um menu novo **Conteúdo → Contatos do site** com as mensagens do formulário "Fale com a gente".

---

## Lista de conferência

Marque cada item ao terminar:

- [ ] **Parte 0.** Programas instalados (GitHub Desktop, Node.js, VS Code)
- [ ] **Parte 1.** Repositório do SmartSystem atualizado no computador
- [ ] **Parte 2.** Tabela de contatos criada no banco (Supabase)
- [ ] **Parte 3.** Tela "Contatos do site" no backoffice (código do SmartSystem)
- [ ] **Parte 4.** Repositório do site criado no GitHub
- [ ] **Parte 5.** Site no ar na Vercel, com o domínio
- [ ] **Parte 6.** Formulários testados
- [ ] **Parte 7.** (Opcional) Aviso por e-mail em contato@smartsummit.com.br
- [ ] **Parte 8.** Rastreamento (Sympla, Meta, Google)
- [ ] **Parte 9.** Google (SEO)

> **Palavras que aparecem no guia**
> - **Repositório:** a pasta do projeto guardada no GitHub, com o histórico de todas as mudanças.
> - **Branch:** uma cópia de trabalho do código. Você muda nela sem mexer no que está no ar (a branch `main`).
> - **Pull request (PR):** o pedido para levar as mudanças de uma branch para a `main`. Ao aprovar ("Merge"), o site/backoffice é atualizado.
> - **Terminal:** a janela onde se digitam comandos. No VS Code: menu **Terminal → New Terminal**. Copie cada comando do guia, cole e aperte Enter.
> - **Migração:** um arquivo `.sql` que muda a estrutura do banco (por exemplo, cria uma tabela).

---

## Parte 0. Preparar o computador (uma vez só)

1. Instale o **GitHub Desktop**: desktop.github.com. Abra e entre com a sua conta do GitHub.
2. Instale o **Node.js** versão LTS (20 ou mais nova): nodejs.org.
3. Instale o **VS Code**: code.visualstudio.com.
4. Confira o Node. Abra o VS Code, vá em **Terminal → New Terminal** e rode:
   ```bash
   node -v
   ```
   Deve aparecer `v20…` ou maior. Se aparecer "comando não encontrado", feche e abra o VS Code de novo (ou reinicie o computador).

---

## Parte 1. Atualizar o repositório do SmartSystem antes de mexer

**Por que:** outras pessoas podem ter mudado o código. Se você trabalhar numa cópia velha, a mudança pode dar conflito ou desfazer o trabalho delas. Sempre atualize **antes** de começar.

### 1.1 Se você ainda não tem o SmartSystem no computador
1. No GitHub Desktop: **File → Clone repository**.
2. Aba **GitHub.com**, escolha `CaduRocha/smasrtsystem`. Em **Local path**, escolha uma pasta fácil (por exemplo, `Documentos/GitHub`).
3. Clique em **Clone**.

### 1.2 Se você já tem: atualize
1. No GitHub Desktop, em **Current repository** (canto superior esquerdo), escolha `smasrtsystem`.
2. Em **Current branch**, escolha `main`.
3. Clique em **Fetch origin**. Se o botão virar **Pull origin**, clique nele.
4. Pronto quando o botão mostrar só "Fetch origin" de novo.

Pelo terminal (mesma coisa), dentro da pasta do SmartSystem:
```bash
git checkout main
```
```bash
git pull
```

> **Se o GitHub Desktop avisar que há mudanças não salvas** ("changes"), alguém editou arquivos nesse computador e não enviou. Não descarte sem saber o que é: pergunte a quem cuida do código.

---

## Parte 2. Criar a tabela de contatos no banco (Supabase)

**O que faz:** cria a tabela `contacts` e a função `submit_contact`, por onde o site grava as mensagens do "Fale com a gente". **Não apaga nem altera nada que já existe.** Se a tabela já existir, o arquivo para sozinho sem mudar nada.

1. Abra o projeto no **supabase.com** (o endereço do projeto é `poyquutntlnvbjfreuge`).
2. No menu da esquerda, clique em **SQL Editor** → **New query**.
3. Abra no computador o arquivo `supabase/smartsystem/20261218120000_contatos_site.sql` (deste pacote), copie **todo** o conteúdo e cole no editor.
4. Clique em **Run**.
   - Se aparecer o aviso *"This query includes destructive operations"*, ele é causado pela linha `revoke`, que só **retira** permissões da função nova. Nada existente é apagado. Pode confirmar.
   - Deu certo quando aparece **Success. No rows returned**.
   - Se aparecer *"A tabela public.contacts já existe: nada foi alterado."* (ou o mesmo aviso sobre a função), ela já foi criada antes: siga em frente.
5. Registre a migração como aplicada (assim o robô do GitHub não tenta aplicar de novo na Parte 3). Numa **New query**, cole e rode:
   ```sql
   insert into supabase_migrations.schema_migrations (version, name)
   values ('20261218120000', 'contatos_site')
   on conflict (version) do nothing;
   ```
   Se der erro *"relation … does not exist"*, o projeto não usa o registro de migrações: ignore e siga.
6. Confira: no menu **Table Editor**, a tabela `contacts` aparece (vazia).

Quem vê os contatos no backoffice: quem tem a permissão do módulo **site** (Administrador e Marketing já têm). O visitante do site só consegue **enviar**, nunca ler.

---

## Parte 3. Tela "Contatos do site" no backoffice (código do SmartSystem)

**O que muda no SmartSystem:**
- Menu novo **Conteúdo → Contatos do site**.
- Lista com filtros: Novos, Respondidos, Arquivados, Todos.
- Contadores no topo: novos, respondidos e total.
- Ao clicar numa mensagem, abre uma janela com:
  - nome, e-mail, empresa, data e a mensagem;
  - de onde a pessoa veio (campanha, Instagram, Google…);
  - os botões **Responder por e-mail**, **Marcar como respondido** e **Arquivar**.
- No modo demonstração (`npm run dev` sem banco), aparece uma mensagem de exemplo.

Tudo está no arquivo `smartsystem/contatos-backoffice.patch` (deste pacote). Um *patch* é uma "receita" de mudanças que o Git aplica sozinho. Ele já foi conferido com a versão atual da `main` e passa na checagem de tipos.

### 3.1 Criar a branch de trabalho
No GitHub Desktop, com o `smasrtsystem` aberto e a `main` atualizada (Parte 1):
1. **Current branch → New branch**.
2. Nome: `contatos-site`. Clique em **Create branch**.

Pelo terminal:
```bash
git checkout -b contatos-site
```

### 3.2 Aplicar as mudanças
1. Copie o arquivo `contatos-backoffice.patch` para **dentro** da pasta do SmartSystem (a mesma pasta que tem o `package.json`).
2. No VS Code: **File → Open Folder**, abra a pasta do SmartSystem e depois **Terminal → New Terminal**.
3. Teste se a receita encaixa (não muda nada ainda):
   ```bash
   git apply --check contatos-backoffice.patch
   ```
   - Se não aparecer nada, está tudo certo: siga para o item 4.
   - Se aparecer `error: patch failed`, o código mudou desde que a receita foi feita. Pare aqui e envie a mensagem de erro para quem te ajuda (ou para o Claude) para gerar uma receita nova.
4. Aplique:
   ```bash
   git apply contatos-backoffice.patch
   ```
5. Apague o arquivo da receita (ele não deve ir para o repositório):
   ```bash
   rm contatos-backoffice.patch
   ```

O que foi alterado (para conferência):

| Arquivo | Mudança |
|---|---|
| `apps/admin/src/app/(painel)/contatos/page.tsx` | **Novo:** a tela "Contatos do site" |
| `apps/admin/src/components/admin/nav.ts` | Item novo no menu Conteúdo (permissão **site**) |
| `apps/admin/src/components/admin/status.tsx` | Etiquetas Novo / Respondido / Arquivado |
| `packages/shared/src/lib/data/types.ts` | Tipo `Contact` |
| `packages/shared/src/lib/data/source.ts` | `contacts` na lista de dados |
| `packages/shared/src/lib/data/supabase/schema.ts` e `supabase/index.ts` | Liga `contacts` à tabela do banco |
| `packages/shared/src/lib/data/mock/index.ts` e `mock/seed.ts` | Mensagem de exemplo no modo demonstração |
| `supabase/migrations/20261218120000_contatos_site.sql` | **Novo:** a mesma migração da Parte 2 |

### 3.3 Testar no computador (modo demonstração, sem mexer no banco)
1. Instale as dependências (só na primeira vez ou quando mudarem):
   ```bash
   npm install
   ```
2. Confira se o código está correto. Deve terminar sem nenhuma linha "error":
   ```bash
   npm run typecheck
   ```
3. Abra o sistema:
   ```bash
   npm run dev
   ```
4. Acesse http://localhost:3001 e entre com `ana.ribeiro@exemplo.com`, senha `smart2027`.
5. No menu, clique em **Conteúdo → Contatos do site**. Deve aparecer a mensagem de exemplo da "Marina Costa". Clique nela e teste os botões.
6. Para parar, volte ao terminal e aperte **Ctrl + C**.

### 3.4 Enviar para o GitHub e publicar
1. No GitHub Desktop, a coluna da esquerda lista os arquivos alterados.
2. Embaixo, em **Summary**, escreva `Contatos do site no backoffice` e clique em **Commit to contatos-site**.
3. Clique em **Publish branch** (ou **Push origin**).
4. Clique em **Create Pull Request**. O navegador abre o GitHub: clique em **Create pull request**.
5. Espere as verificações ficarem verdes. Depois, clique em **Merge pull request** → **Confirm merge**.

Pelo terminal (no lugar dos itens 1 a 3):
```bash
git add -A
```
```bash
git commit -m "Contatos do site no backoffice"
```
```bash
git push -u origin contatos-site
```

**O que acontece depois do Merge:**
- **Backoffice:** a Vercel publica o backoffice sozinha em alguns minutos. Acompanhe em vercel.com → projeto do backoffice → **Deployments**.
- **Banco:** o robô "Migrações do banco" roda (GitHub → aba **Actions**).
  - Como a migração já foi registrada na Parte 2, ele não aplica de novo.
  - Se ficar **vermelho** com a mensagem "A tabela public.contacts já existe", faltou o item 5 da Parte 2: rode-o e clique em **Re-run jobs**.
- **Conferir:** abra o backoffice de produção → **Conteúdo → Contatos do site**. A lista aparece vazia até chegar a primeira mensagem do site.

> Se a sua equipe usa a branch `develop` (homologação), crie o pull request para `develop` primeiro, teste em `admin-hml…` e depois faça outro de `develop` para `main`.

---

## Parte 4. Criar o repositório do site no GitHub

1. **Descompacte** `smartsummit-site.zip` numa pasta fácil (por exemplo, `Documentos/GitHub/smartsummit-site`).
   - Dentro dela devem estar `package.json`, `site.config.json`, `src`, `public` etc.
   - Não pode ter uma pasta dentro da outra (`smartsummit-site/smartsummit-site`).
2. No **GitHub Desktop**: **File → Add local repository** e escolha essa pasta.
3. Vai aparecer *"This directory does not appear to be a Git repository"*. Clique no link **create a repository**.
   - Name: `smartsummit-site`.
   - Deixe **Git ignore** e **License** em *None*: o pacote já tem o `.gitignore`.
   - Clique em **Create repository**.
4. Clique em **Publish repository**.
   - Deixe marcado **Keep this code private**.
   - Em **Organization**, escolha a conta certa (a sua ou a da empresa).
   - Clique em **Publish repository**.
5. Confira no github.com: o repositório `smartsummit-site` aparece com as pastas `src`, `public`, `scripts` etc. As pastas `node_modules` e `dist` **não** devem aparecer.

<details>
<summary>Pelo terminal (alternativa ao GitHub Desktop)</summary>

1. No github.com, clique em **+ → New repository**.
2. Nome `smartsummit-site`, marque **Private** e **não** marque "Add a README". Clique em **Create repository**.
3. No terminal, dentro da pasta do site, rode os comandos abaixo (troque `SUA-CONTA` pela conta do GitHub):

```bash
git init -b main
```
```bash
git add -A
```
```bash
git commit -m "Site SmartSummit 2027"
```
```bash
git remote add origin https://github.com/SUA-CONTA/smartsummit-site.git
```
```bash
git push -u origin main
```
</details>

**Quando atualizar o site depois:**
1. Troque os arquivos na pasta.
2. No GitHub Desktop, faça **Commit to main** e depois **Push origin**.
3. A Vercel publica sozinha.

---

## Parte 5. Colocar o site no ar (Vercel)

### 5.1 Pegar a chave pública do Supabase
1. No supabase.com, abra **Project Settings → API Keys**.
2. Copie a chave **anon / publishable**. É a mesma `NEXT_PUBLIC_SUPABASE_ANON_KEY` que o SmartSystem já usa.
3. **Nunca** use a chave `service_role` / *secret* no site. Ela dá acesso total ao banco.

### 5.2 Criar o projeto na Vercel
1. Em **vercel.com**, clique em **Add New → Project**.
2. Em **Import Git Repository**, escolha `smartsummit-site` e clique em **Import**.
   - Se ele não aparecer, clique em **Adjust GitHub App Permissions** e libere o repositório.
3. Não mude **Framework**, **Build Command** nem **Output**: o arquivo `vercel.json` já define tudo.
4. Abra **Environment Variables** e crie as três:

   | Name | Value |
   |---|---|
   | `SITE_URL` | `https://smartsummit.com.br` |
   | `SUPABASE_URL` | `https://poyquutntlnvbjfreuge.supabase.co` |
   | `SUPABASE_ANON_KEY` | a chave copiada no 5.1 |

5. Clique em **Deploy**. Em 1 ou 2 minutos aparece um endereço `smartsummit-site-xxxx.vercel.app`. Abra e confira.

### 5.3 Apontar o domínio
> **Atenção:** pelo `DEPLOY.md` do SmartSystem, o domínio `smartsummit.com.br` pode estar ligado ao **site antigo do SmartSystem** (`apps/site`) na Vercel. Um domínio só pode estar em um projeto.
> 1. Abra o projeto antigo → **Settings → Domains**.
> 2. Remova `smartsummit.com.br` e `www.smartsummit.com.br`.
> 3. Só então adicione os dois no projeto novo.
>
> O backoffice (`admin.smartsummit.com.br`) não muda.

1. No projeto `smartsummit-site`: **Settings → Domains → Add**. Adicione `smartsummit.com.br` e depois `www.smartsummit.com.br`.
2. Se a Vercel pedir registros de DNS, crie-os onde o domínio está registrado (Registro.br, Cloudflare etc.) exatamente como ela mostrar.
3. Espere o selo **Valid Configuration**. Leva de minutos a algumas horas.
4. Se o domínio final for outro, troque a variável `SITE_URL` e faça **Redeploy**.

**Quando publicar de novo:** a cada `Push` no repositório do site, ou em **Deployments → ⋯ → Redeploy**. Faça isso também quando quiser que o Google leia os palestrantes novos (o HTML é gerado na publicação; os visitantes já veem os dados novos na hora).

---

## Parte 6. Testar os formulários

| Formulário | Onde fica | Vai para |
|---|---|---|
| **Fale com a gente** | rodapé da Home | **Contatos do site** + notificação "Nova mensagem pelo site" |
| **Media Kit** | `/patrocine/` | tabela `leads` + notificação "Novo interesse em patrocínio" |

1. Abra o site publicado e envie um contato de teste. O botão mostra "Enviando…" e depois a confirmação.
2. No backoffice: o sino mostra a notificação e a mensagem aparece em **Conteúdo → Contatos do site**.
3. Envie também o Media Kit em `/patrocine/`.
4. Apague as mensagens de teste no backoffice (ícone da lixeira).

O que vai junto em cada envio:
- **Contato:** a origem da visita (UTMs, fbclid, gclid, página e versão A/B), visível na janela da mensagem.
- **Media Kit:** a cota escolhida vai em "interesse"; o cargo e a campanha vão escritos na mensagem.

### Se algo falhar
| O que acontece | Causa provável | Como resolver |
|---|---|---|
| Só o "Fale com a gente" falha (Media Kit funciona) | A Parte 2 não foi feita | Faça a Parte 2 |
| Todos os envios falham | `SUPABASE_ANON_KEY` ausente ou errada | Confira a variável na Vercel e faça Redeploy |
| Erro 401 no console do navegador | Usou a chave errada (por exemplo, a `service_role`) | Use a chave **anon / publishable** |
| Erro "Edição inválida" | O slug da edição mudou no SmartSystem | Ajuste `eventSlug` em `site.config.json` (hoje `smartsummit-2027`) |
| Menu "Contatos do site" não aparece | O perfil não tem a permissão **site**, ou a Parte 3 ainda não foi publicada | Administração → Usuários e permissões; confira o deploy do backoffice |
| Palestrantes ou patrocinadores não aparecem | Não estão **publicados** (palestrante também precisa estar **confirmado**), ou a seção está oculta no canvas | Publique no backoffice ou mude o ajuste no canvas |
| Grava, mas não chega e-mail | Webhook ou Resend (Parte 7) | Supabase → **Edge Functions** → `notify-lead` → **Logs** |

---

## Parte 7. (Opcional) Receber cada envio por e-mail

O backoffice já avisa pelo sino. Para também receber um e-mail em contato@smartsummit.com.br a cada envio:

1. **Conta de envio.**
   1. Crie uma conta em **resend.com** (tem plano gratuito).
   2. Em **Domains → Add domain**, informe `smartsummit.com.br` e crie no DNS os registros mostrados.
   3. Espere aparecer **Verified**.
   4. Em **API Keys → Create API Key**, copie a chave.
2. **Publicar a função**, no terminal, dentro da pasta do site. Rode um comando por vez:
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref poyquutntlnvbjfreuge
   ```
   ```bash
   npx supabase functions deploy notify-lead --no-verify-jwt
   ```
3. **Segredos.** No Supabase, em **Edge Functions → Secrets**, crie:
   - `RESEND_API_KEY`: a chave do Resend.
   - `WEBHOOK_SECRET`: um texto longo inventado por você.
   - `MAIL_TO` (opcional): o padrão já é `contato@smartsummit.com.br`.
4. **Gatilho.** Em **Database → Webhooks → Create a new hook**:
   - Nome `lead-contatos`, tabela `contacts`, evento **Insert**.
   - Tipo **Supabase Edge Functions**, função `notify-lead`, método POST.
   - Em **HTTP Headers**, adicione `x-webhook-secret` com o mesmo texto do `WEBHOOK_SECRET`.
   - Repita para a tabela `leads`, com o nome `lead-patrocinio`.
5. Envie um teste. O e-mail chega com nome, empresa, mensagem e campanha. Responder o e-mail responde direto para quem enviou.

---

## Parte 8. Rastreamento: Meta Ads, Google Ads e Sympla

### Como funciona
1. **Quando a pessoa chega**, o site guarda por 90 dias de onde ela veio:
   - as UTMs (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`);
   - os IDs de clique: `fbclid` (Meta) e `gclid`, `gbraid`, `wbraid` (Google).
2. **Quando ela clica em comprar**, tudo isso vai junto no link do Sympla.
   - Sem campanha, o link leva `utm_source=SmartSummit2027` e `utm_content=site-A-vip-full` (versão + ingresso), para saber qual botão vendeu.
3. **No mesmo clique**, o site dispara `InitiateCheckout` (Pixel) e `begin_checkout` (GA4).
4. **No Sympla**, o mesmo Pixel e o mesmo GA4 registram a compra e a ligam ao anúncio.

### O que configurar fora do site
1. **Sympla** (área do produtor → evento → integrações de rastreamento):
   - Pixel da Meta: `648474480088837`
   - Google Analytics 4: `G-T7FQ6070KT`
   - Se não achar o menu, o suporte do Sympla indica onde fica.
2. **GA4, domínios cruzados.** Administrador → Fluxos de dados → seu fluxo → Configurar definições da tag → **Configurar seus domínios**. Adicione `smartsummit.com.br` e `sympla.com.br`.
3. **GA4, conversões.** Administrador → Eventos. Marque como evento principal:
   - `purchase` (vem do Sympla)
   - `generate_lead` (formulários)
   - `begin_checkout` (opcional)
4. **Meta.**
   1. Verifique o domínio `smartsummit.com.br` em Configurações da empresa → Segurança da marca → Domínios.
   2. No Gerenciador de Eventos → Pixel `648474480088837` → **Testar eventos**, abra o site e confira PageView, ViewContent, InitiateCheckout e Lead.
5. **Anúncios.**
   - **Meta:** em todo anúncio, preencha os **Parâmetros de URL** com:
     `utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_term={{adset.name}}`
   - **Google Ads:** deixe a **codificação automática** (auto-tagging) ligada.
6. **Google Ads com conversão própria** (opcional): preencha `googleAdsId`, `googleAdsCheckoutLabel` e `googleAdsLeadLabel` em `site.config.json`.

> **Atenção ao código do GA que foi enviado.**
> - Ele usava `googletagmanager.com/gtm.js?id=G-T7FQ6070KT`, que é o endereço do Gerenciador de Tags e não funciona com um ID `G-`.
> - O site usa o formato correto: `gtag/js?id=G-T7FQ6070KT`.
> - Se o código antigo foi colado em outro lugar (no Sympla, por exemplo), troque pelo correto.

### Eventos enviados pelo site
| Ação | Meta Pixel | GA4 |
|---|---|---|
| Abrir a página | PageView | page_view |
| Ver a seção de ingressos | ViewContent | view_item |
| Clicar em comprar (Sympla) | InitiateCheckout | begin_checkout |
| Pedir proposta de grupo | GroupQuote | group_quote |
| Enviar contato / Media Kit | Lead | generate_lead |
| Compartilhar ingresso | Share | share |
| Rolar 50% / 90% | ScrollDepth | scroll_depth |
| Ver a versão A ou B | ABVariantView | parâmetro `page_variant` |

---

## Parte 9. Google (SEO), depois de publicar

1. **Google Search Console** (search.google.com/search-console):
   1. Adicione a propriedade de domínio `smartsummit.com.br` e confirme pelo DNS.
   2. Em **Sitemaps**, envie `https://smartsummit.com.br/sitemap.xml`.
   3. Em **Inspeção de URL**, peça a indexação de `/` e de `/patrocine/`.
2. **Teste de pesquisa aprimorada** (search.google.com/test/rich-results): confira se a Home aparece como **Evento**.
3. **Compartilhamento:** cole o link no WhatsApp e no Depurador de Compartilhamento da Meta para ver a imagem e o título.
4. **Pendentes:** o canvas ainda tem textos entre colchetes, como `[PREÇO GRUPO]` e `[Nº DE INGRESSOS]`. Troque antes de divulgar.
5. **Teste A/B:** use `/lp/` nos anúncios da Versão B e compare no GA4 pelo `page_variant` e pelo `utm_content`.

---

## Anexo A. De onde vêm os dados do site

O site lê o mesmo Supabase do SmartSystem, só o que já é público. Ele não lê nenhum dado pessoal (CPF, e-mail, telefone, valores).

| No site | Vem do SmartSystem | Aparece quando |
|---|---|---|
| Palestrantes | `public_speakers` | **confirmado** e **publicado** no backoffice |
| Programação | sessões + palestras + palcos + trilhas | palestra **publicada** e sessão não cancelada |
| Patrocinadores | `public_sponsors` + cotas | **publicado**; agrupado e ordenado pela cota |
| Fale com a gente | `submit_contact` → `contacts` | vai para **Contatos do site** |
| Media Kit | `submit_lead` → `leads` | vai para Patrocinadores / notificações |

As seções **Palestrantes** e **Programação** estão ocultas no canvas, nos ajustes "Seção Palestrantes" e "Seção Programação". Para exibi-las:
1. Mude o ajuste para **mostrar**.
2. Atualize o site (Anexo B).

## Anexo B. Atualizar o site a partir do canvas

1. No canvas, baixe as páginas alteradas e substitua em `src/pages/` (mesmos nomes).
2. Imagens novas do canvas vão em `public/assets/`, com o ID que aparece em `/_blob/<ID>`. O build avisa se faltar alguma.
3. (Opcional) Teste no computador, um comando por vez:
   ```bash
   npm install
   ```
   ```bash
   npm run build
   ```
   ```bash
   npm run preview
   ```
   Abra http://localhost:4173. Para o teste automático (requer Playwright):
   ```bash
   node scripts/teste-local.cjs
   ```
4. No GitHub Desktop: **Commit to main** → **Push origin**. A Vercel publica sozinha.

## Anexo C. O que tem no pacote
```
site.config.json           domínio, IDs de rastreamento, títulos e descrições das páginas
src/pages/*.dc.html        páginas exportadas do canvas (o visual)
src/runtime/dc-lite.js     motor que roda as páginas no navegador e no build
src/runtime/data.js        leitura dos dados do SmartSystem
src/runtime/site.js        formulários, Pixel e GA4
scripts/build.mjs          gera o site final (HTML com SEO, sitemap, robots)
public/assets/             imagens, fontes, vídeo e PDF do Media Kit
supabase/smartsystem/      migração dos contatos (Parte 2)
supabase/functions/        aviso por e-mail (Parte 7)
smartsystem/               receita (patch) da tela de contatos para o SmartSystem (Parte 3)
```

Dúvidas sobre o evento: **contato@smartsummit.com.br**
