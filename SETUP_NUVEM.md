# Guia Rápido: Configurar Sincronização na Nuvem (Supabase + Vercel)

O aplicativo **Meus Gastos** funciona 100% no modo local por padrão. Para ativar o login e sincronizar seus gastos, investimentos e comprovantes em tempo real entre o **computador** e o **iPhone / Android**, siga estes **4 passos simples**:

---

### Passo 1: Criar um Projeto Gratuito no Supabase
1. Acesse [supabase.com](https://supabase.com) e clique em **New Project**.
2. Escolha um nome (ex.: `meus-gastos`), defina uma senha para o banco e selecione a região **South America (São Paulo)**.
3. *(Opcional, mas recomendado para praticidade)* No menu lateral **Authentication → Providers → Email**, você pode desmarcar **"Confirm email"** caso queira criar a conta e já entrar na hora sem precisar clicar em link de confirmação por e-mail.

---

### Passo 2: Rodar o Script SQL de Tabelas e Segurança
1. No menu lateral do Supabase, abra **SQL Editor** → **New query**.
2. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](./supabase/schema.sql) deste projeto, cole no editor e clique em **Run**.
3. Pronto! As 7 tabelas com segurança `Row Level Security (RLS)` e o bucket privado de comprovantes (`receipts`) serão criados automaticamente.

---

### Passo 3: Configurar no Seu Computador (`.env`)
1. No painel do Supabase, vá em **Project Settings (ícone de engrenagem) → API**.
2. Copie a **Project URL** e a chave pública **`anon` / `public`**.
3. Na pasta `meu-controle-app`, crie um arquivo chamado **`.env`** (copiando de `.env.example`) e preencha:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua_chave_anon_publica_aqui
```

4. Reinicie o servidor local (`npm run dev -- --host`).

---

### Passo 4: Ativar no Seu Link da Vercel (Para o Celular)
1. Abra seu projeto na Vercel (`vercel.com` → **Settings → Environment Variables**).
2. Adicione as mesmas duas variáveis:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Vá na aba **Deployments**, clique nos três pontinhos do último deploy e escolha **Redeploy**.

Assim que publicar, basta tocar em **"Modo local / Entrar"** no PC e no celular usando o mesmo e-mail e senha!
