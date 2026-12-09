# MEGABAZZAR — Marketplace Multiloja para o Comércio Moçambicano

> **"O comércio moçambicano num só lugar."**
> *"A tua loja. Os teus clientes. O teu negócio."*

MEGABAZZAR é uma plataforma multiloja progressiva (PWA) construída para o mercado moçambicano (`pt-MZ`, moeda `MZN / MT`, fuso horário `Africa/Maputo`, datas `DD/MM/YYYY`), com **0% de comissão sobre vendas**, pagamento directo de clientes aos comerciantes e gestão de assinaturas com verificação manual obrigatória pelo administrador.

---

## 1. Modelo de Negócio e Regras Fundamentais

1. **0% de Comissão sobre Vendas**: Os clientes pagam directamente aos comerciantes (M-Pesa, e-Mola, mKesh ou pagamento na entrega). A MEGABAZZAR nunca retém nem redistribui receitas das vendas das lojas.
2. **Assinatura por Loja**:
   - **Plano Mensal**: `175 MT` — Duração de `30 dias`.
   - **Plano Trimestral (Mais Económico)**: `300 MT` — Duração de `90 dias` (poupança de `225 MT` face a 3 renovações mensais).
   - Os valores e durações podem ser ajustados futuramente no Painel do Administrador (`Definições`).
3. **Contactos Oficiais Exclusivos de Assinatura**:
   - Contacto 1: `876568561`
   - Contacto 2: `846568561`
4. **Verificação Manual Obrigatória**:
   - O comprovativo SMS copiado e a captura de ecrã opcional constituem evidência submetida pelo comerciante — **nunca activam automaticamente a assinatura**.
   - Cada referência de transacção é registada de forma atómica em `/used_transaction_refs/{refNormalizada}` para bloquear submissões duplicadas.
   - Apenas o `SUPER_ADMIN` pode confirmar o pagamento após validação independente na carteira oficial da MEGABAZZAR.
   - A aprovação nunca reinicia uma assinatura já activa; quando há renovação antecipada ou extensão manual, os dias são acrescentados à data de expiração vigente.
5. **Controlo Automático de Visibilidade**:
   - Lojas com assinatura expirada, pendente, em análise ou suspensa deixam automaticamente de aparecer no marketplace público e no link `/loja/:storeSlug` (aplicado tanto na aplicação como nas `firestore.rules`).

---

## 2. Arquitectura Técnica

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Recharts, jsPDF, Lucide Icons, Tema Claro/Escuro.
- **PWA**: `vite-plugin-pwa` com Web App Manifest (`standalone`), ícones Android/iOS (`192x192`, `512x512`, `maskable`, `180x180`), Service Worker Workbox com suporte offline e botão de instalação no cabeçalho.
- **Base de Dados e Autenticação**: Firebase Authentication (Google 1 Clique + Email/Palavra-passe) + Cloud Firestore (26 colecções modeladas em `firebase-blueprint.json`, incluindo `service_portfolio`, protegidas por `firestore.rules` validadas com `@firebase/eslint-plugin-security-rules`).
- **Separação Financeira Estrita**:
  - Receitas de assinatura da MEGABAZZAR (`/subscription_payments`, `/subscription_receipts`) são isoladas das vendas directas dos comerciantes (`/orders`, `/order_payments`).
  - Exportação de relatórios financeiros em **CSV** e **PDF** (incluindo recibos individuais em PDF).

---

## 3. Instalação e Execução Local

### Pré-requisitos
- Node.js 20+
- npm 10+

### Passos
```bash
# 1. Instalar dependências
npm install

# 2. Executar em modo de desenvolvimento (porta 3000)
npm run dev

# 3. Verificar tipos e compilação de produção
npm run build
```

---

## 4. Configuração do Firebase e Base de Dados

A configuração activa do projecto Firebase encontra-se em `/firebase-applet-config.json` (gerado durante o provisionamento).

### 4.1 Autenticação (Firebase Authentication)
- **Google Sign-In**: Activo e pronto a usar imediatamente em `/entrar`.
- **Email e Palavra-passe**: Suportado na interface (`/entrar`, incluindo recuperação de senha via `sendPasswordResetEmail`). Para permitir registo por email/senha em produção, active o fornecedor **Email/Password** na consola Firebase (`Authentication -> Sign-in method -> Email/Password`).

### 4.2 Regras de Segurança Firestore (`firestore.rules`)
O ficheiro `/firestore.rules` implementa controlo de acesso baseado em funções (`SUPER_ADMIN`, `MERCHANT`, `CUSTOMER`), validação de campos e limites de tamanho, protecção contra auto-elevação de privilégios e prevenção de referências duplicadas.

Para validar localmente as regras:
```bash
npx eslint firestore.rules
```

---

## 5. Criação e Gestão do Administrador (`SUPER_ADMIN`)

- A conta principal de administrador configurada nas regras de segurança é:
  - `macassasamito@gmail.com` (requer `email_verified == true` no Firebase Auth).
- Ao iniciar sessão com esta conta em `/entrar`, o utilizador obtém automaticamente acesso ao **Painel Central do Administrador** (`/admin`), incluindo:
  - **Verificação de Pagamentos** (área dedicada para consultar comprovativos SMS e imagens sem procurar mensagens no WhatsApp).
  - **GESTÃO DE ASSINATURAS** (aprovar, rejeitar, pedir informação adicional, adicionar notas internas e estender manualmente).
  - Gestão de Lojas & Comerciantes, Marketplace, Relatórios Financeiros (CSV/PDF), Definições da Plataforma e Registo de Auditoria.
- **Adicionar administradores adicionais**: Um `SUPER_ADMIN` autenticado pode criar um documento em `/admins/{uid}` no Firestore com `{ role: "SUPER_ADMIN", email: "...", createdAt: "..." }`.

---

## 6. Configuração de Planos e Assinaturas

As definições vivem em `/platform_settings/global` (inicializadas automaticamente com os valores oficiais caso ainda não existam):
- `monthlyPriceMZN`: `175`
- `monthlyDurationDays`: `30`
- `quarterlyPriceMZN`: `300`
- `quarterlyDurationDays`: `90`
- `paymentContact1`: `"876568561"`
- `paymentContact2`: `"846568561"`

Podem ser actualizadas em tempo real no separador **Definições** do Painel do Administrador (`/admin`).

---

## 7. Operadoras de Pagamento Móvel em Moçambique (M-Pesa, e-Mola, mKesh)

A plataforma inclui toda a arquitectura de recolha de contas directas dos comerciantes (`/merchant_payment_accounts`), checkout separado por loja, submissão de referências/comprovativos e registo de eventos (`/payment_webhooks`), **sem credenciais fictícias**.

### O que funciona hoje (100% operacional sem contrato externo):
- Pagamento directo manual do cliente ao número M-Pesa / e-Mola / mKesh configurado pelo comerciante ou Pagamento na Entrega.
- Submissão de comprovativo de assinatura da MEGABAZZAR para os contactos `876568561` e `846568561`, com fila de verificação manual no Painel Admin.

### O que requer acordos comerciais externos para automação de pagamentos/webhooks:
1. **M-Pesa (Vodacom Moçambique)**: Contrato de comerciante / Open API M-Pesa (C2B), chave pública RSA, API Key e código de serviço (`ServiceProviderCode`).
2. **e-Mola (Movitel)**: Acordo empresarial e-Mola API e credenciais de webhook/callback.
3. **mKesh (Tmcel)**: Contrato de integração mKesh Merchant API.
4. **Backend dedicado (Cloud Functions / Express)** para armazenar segredos da operadora em variáveis de ambiente do servidor e validar assinaturas de webhook antes de gravar em `/payment_webhooks`.

---

## 8. Variáveis de Ambiente

Consulte `.env.example`. Nenhuma chave privada deve ser incluída no código cliente:
- `APP_URL`: URL público da aplicação (usado para links partilháveis de lojas `/loja/:slug`).
- Credenciais futuras de APIs de pagamento (M-Pesa/e-Mola/mKesh) devem ser configuradas exclusivamente no servidor (Cloud Functions / backend seguro).

---

## 9. Migração para GitHub e Hostinger (Deployment)

Consulte o guia completo passo a passo em [`DEPLOY_HOSTINGER.md`](./DEPLOY_HOSTINGER.md). Em resumo:
1. Execute `npm run lint && npm run lint:rules && npm run build` para validar tudo e gerar a pasta optimizada `/dist` (com Service Worker, `manifest.webmanifest` e `.htaccess`).
2. Publique o código no **GitHub** (o repositório inclui pipelines automáticos em `.github/workflows/ci.yml` e `.github/workflows/deploy-hostinger.yml`).
3. Importe o repositório directamente na **Hostinger** (ou envie `/dist` para `public_html` via FTPS) e adicione o seu domínio em **Firebase Authentication → Settings → Authorized domains**.

---

## 10. Principais Rotas da Aplicação

| Rota | Descrição |
| --- | --- |
| `/` | Marketplace público (pesquisa, filtros por categoria e província, produtos físicos e digitais, grade 2x2 no telemóvel) |
| `/servicos` | Directório de Prestadores de Serviços (jardineiro, babá, empregada doméstica, diarista, canalizador, carpinteiro, pedreiro, arquitecto e portfólios) |
| `/lojas` | Directório de lojas aprovadas com assinatura activa |
| `/loja/:storeSlug` | Loja independente partilhável com identidade própria, contacto WhatsApp e catálogo exclusivo |
| `/produto/:productId` | Página de detalhe do produto com galeria, variações, stock e botão WhatsApp directo |
| `/entrar` | Autenticação simplificada (Login em 1 Clique com Google, Email/Palavra-passe rápido e recuperação) |
| `/abrir-loja` | Registo de comerciante, produtor digital ou prestador de serviços com verificação automática do slug |
| `/checkout` | Finalização de compra rápida com login inline, endereços guardados e pagamento directo por loja |
| `/conta` | Área do cliente (perfil, endereços guardados, favoritos, histórico de pedidos e pagamentos) |
| `/comerciante` | Painel do Comerciante (produtos físicos/digitais, portfólio de serviços, pedidos, contas M-Pesa/e-Mola/mKesh, assinatura) |
| `/painel-demo` | Painel demonstrativo interactivo da loja exemplo **Inclucomerce** |
| `/admin` | Painel Central do Administrador (Verificação de Pagamentos, Gestão de Assinaturas, Lojas, Finanças CSV/PDF, Auditoria) |
| `/apresentacao` | Apresentação Oficial de Lançamento da Marca MEGABAZZAR (pronta para visualização ou exportação em PDF/impressão) |

---

## 11. Testes e Garantia de Qualidade

Consulte o ficheiro `/QA_TESTING_REPORT.md` para o relatório detalhado dos 25 cenários de teste, separando claramente verificações automatizadas concluídas (TypeScript, build Vite/PWA, ESLint das `firestore.rules`) de testes funcionais manuais e integrações dependentes de operadoras externas.
