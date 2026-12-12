# Guia de Deploy: GitHub → Hostinger (MEGABAZZAR)

Este projecto está 100% preparado para ser enviado ao **GitHub** e importado directamente na **Hostinger**, com suporte completo a:
- Rotas SPA do React (`/servicos`, `/lojas`, `/loja/:slug`, `/painel-demo`, `/admin`, `/comerciante`, `/produto/:id`, `/checkout`) via `public/.htaccess` (copiado automaticamente para `dist/.htaccess`).
- Redireccionamento automático para HTTPS compatível com proxy/Cloudflare (`X-Forwarded-Proto`) e cabeçalhos seguros compatíveis com Login Google (Firebase Auth).
- PWA instalável (`manifest.webmanifest`, Service Worker `sw.js` e ícones PNG).
- Build optimizado por chunks (`vendor-react`, `vendor-firebase`, `vendor-charts`, `vendor-pdf` e páginas em carregamento dinâmico) para carregamento rápido em redes móveis de Moçambique.

---

## Passo 1: Enviar o Projecto para o GitHub

No seu computador (ou usando o botão de exportação para GitHub no Google AI Studio):

```bash
git init
git add .
git commit -m "Versão inicial MEGABAZZAR pronta para Hostinger"
git branch -M main
git remote add origin https://github.com/SEU-UTILIZADOR/megabazzar.git
git push -u origin main
```

> **Segurança:** O ficheiro `.gitignore` já bloqueia `.env*`, `node_modules/`, `dist/` e `dev-dist/` para evitar envio de segredos ou artefactos temporários, mantendo o `server.js` e o `firebase-applet-config.json` (apenas configuração pública do cliente Firebase) prontos no repositório para o deploy na Hostinger.

---

## Passo 2: Importar e Hospedar na Hostinger

### Opção A — Importação Directa do GitHub na Hostinger (Node.js / Aplicação Web — Recomendada)

1. Entre no **hPanel da Hostinger** → **Websites** → **Adicionar Website** → **Node.js / Aplicação Web** (ou **Importar do GitHub**).
2. Ligue a sua conta GitHub e seleccione o repositório **`megabazzar`** (branch `main`).
3. Configure os parâmetros exactamente assim:
   - **Versão do Node.js**: `22.x` (ou mínimo `20.x`)
   - **Entry file (Ficheiro de Entrada)**: `server.js` *(já incluído na raiz do repositório e configurado para escutar `process.env.PORT`)*
   - **Comando de Instalação**: `npm install`
   - **Comando de Build**: `npm run build`
   - **Comando de Arranque (Start Command)**: `npm start`
   - **Pasta de Saída (se pedida para Vite estático)**: `dist`
4. Clique em **Implementar (Deploy)**. A Hostinger vai compilar e iniciar automaticamente via `server.js` sempre que fizer `git push` para `main`.

---

### Opção B — Alojamento Web Partilhado / Cloud Hostinger (`public_html`) com Deploy Automático via GitHub Actions

Se o seu plano Hostinger for **Web Hosting Partilhado / Cloud (PHP/HTML em `public_html`)**, o repositório já inclui os workflows `.github/workflows/ci.yml` e `.github/workflows/deploy-hostinger.yml`:

1. No **hPanel da Hostinger**, vá a **Ficheiros → Contas FTP** e copie:
   - **IP / Servidor FTP** (ex.: `ftp.seudominio.co.mz` ou o endereço IP)
   - **Utilizador FTP** (ex.: `u123456789`)
   - **Palavra-passe FTP**
2. No seu repositório **GitHub**, vá a **Settings → Secrets and variables → Actions → New repository secret** e crie estes 3 segredos:
   - `HOSTINGER_FTP_SERVER` → servidor FTP da Hostinger
   - `HOSTINGER_FTP_USERNAME` → utilizador FTP
   - `HOSTINGER_FTP_PASSWORD` → palavra-passe FTP
   - *(Opcional)* `HOSTINGER_SERVER_DIR` → `/public_html/` (padrão já configurado)
3. Faça um `git push` para `main` (ou clique em **Actions → Deploy MEGABAZZAR to Hostinger → Run workflow**). O GitHub valida o TypeScript, as `firestore.rules`, compila `dist/` (incluindo `.htaccess`) e envia tudo automaticamente para a Hostinger.

> **Alternativa manual rápida:** Execute `npm install && npm run build` localmente e carregue todo o conteúdo da pasta `dist/` (incluindo o ficheiro oculto `.htaccess`) para `public_html` no Gestor de Ficheiros da Hostinger.

---

## Passo 3 (OBRIGATÓRIO): Autorizar o Domínio no Firebase Authentication

Para que o **Login em 1 Clique com Google** e o acesso de clientes, comerciantes e administrador (`macassasamito@gmail.com`) funcionem no seu domínio da Hostinger:

1. Aceda à **Consola Firebase** do projecto `natural-buckeye-wtvkm`.
2. Vá a **Authentication → Settings → Authorized domains**.
3. Clique em **Add domain** e adicione o seu domínio da Hostinger (`megabazzartudoem1.incluarte.online` ou o seu domínio próprio).
4. Active o certificado **SSL (HTTPS)** no hPanel da Hostinger (gratuito via Let's Encrypt).
5. Por padrão, o `src/firebase.ts` usa `natural-buckeye-wtvkm.firebaseapp.com` como `authDomain` para que o pop-up do Google funcione imediatamente em alojamento estático (`public_html`) sem cair na página 404. Se estiver a correr via Node (`server.js`), o servidor já inclui proxy para `/__/auth/**` e `/__/firebase/**`; caso queira usar o domínio próprio também como `authDomain`, defina `VITE_USE_CUSTOM_AUTH_DOMAIN=true` antes do build e confirme `https://SEU_DOMINIO/__/auth/handler` nos URIs de redireccionamento do cliente OAuth na Google Cloud.

---

## Verificação Pós-Deploy

Após publicar na Hostinger, teste estes 5 endereços directamente no navegador (e faça `F5` / recarregar para confirmar que o `.htaccess` está activo):
1. `https://seudominio.com/` — Marketplace principal (Produtos físicos e digitais)
2. `https://seudominio.com/servicos` — Directório de Prestadores de Serviços & Portfólio
3. `https://seudominio.com/loja/inclucomerce` — Loja modelo Inclucomerce
4. `https://seudominio.com/painel-demo` — Painel do Comerciante Exemplo
5. `https://seudominio.com/entrar` — Login rápido 1 clique Google no domínio da Hostinger
