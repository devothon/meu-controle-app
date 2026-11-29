# Diagnóstico Técnico e Funcional Completo — `meu-controle-app`

> **Data do diagnóstico:** 28/11/2026  
> **Versão analisada:** `2.1.0` (branch `main`, commit `3327641`)  
> **Objetivo deste documento:** Mapear com precisão técnica e funcional 100% do estado atual do aplicativo **Meus Gastos** (`meu-controle-app`), servindo de base arquitetural para a próxima evolução (autenticação, sincronização em nuvem entre PC e celular e melhorias de UX).

---

## 1. Visão Geral e Stack (`package.json`)

O sistema é uma **Single-Page Application (SPA) e Progressive Web App (PWA)** construída em **React 18 + Vite 5 + TypeScript**, com persistência **100% local (client-side)** baseada em `IndexedDB` (`localforage`) e estilização via **Tailwind CSS v3** combinada com **CSS Variables** para suporte instantâneo a múltiplos temas.

### 1.1. Dependências de Produção (`dependencies`)

| Pacote | Versão (`package.json`) | Papel no Sistema |
| :--- | :--- | :--- |
| `react` | `^18.3.1` | Biblioteca base de renderização de componentes e hooks de estado. |
| `react-dom` | `^18.3.1` | Montagem da árvore React no DOM (`createRoot`). |
| `lucide-react` | `^0.460.0` | Biblioteca de ícones vetoriais (categorias, meios de pagamento, navegação e ações). |
| `recharts` | `^2.13.3` *(resolvido `2.15.4`)* | Gráficos interativos responsivos (`PieChart`, `BarChart`, `AreaChart`). |
| `localforage` | `^1.10.0` | Abstração assíncrona sobre `IndexedDB` (com fallback para WebSQL/`localStorage`). |
| `pdfjs-dist` | `^4.8.69` | Leitura e extração posicional de texto de extratos bancários em `.pdf` (carregado sob demanda via `import()` dinâmico). |

### 1.2. Dependências de Desenvolvimento (`devDependencies`)

| Pacote | Versão (`package.json`) | Papel no Sistema |
| :--- | :--- | :--- |
| `vite` | `^5.4.11` *(resolvido `5.4.21`)* | Bundler de produção (Rollup) e servidor de desenvolvimento com HMR. |
| `@vitejs/plugin-react` | `^4.3.3` | Plugin oficial do Vite para Fast Refresh e JSX/TSX. |
| `typescript` | `^5.6.3` | Verificação estática de tipos em modo estrito (`strict: true`). |
| `tailwindcss` | `^3.4.15` | Utilitários CSS e mapeamento de cores semânticas baseadas em variáveis CSS. |
| `postcss` | `^8.4.49` | Processador CSS integrado ao pipeline do Vite. |
| `autoprefixer` | `^10.4.20` | Adição automática de prefixos de compatibilidade entre navegadores. |
| `@types/react` | `^18.3.12` | Tipagens TypeScript para React 18. |
| `@types/react-dom` | `^18.3.1` | Tipagens TypeScript para ReactDOM 18. |

### 1.3. Scripts (`package.json`)

- `"dev": "vite"` — Inicia o servidor local de desenvolvimento (usado com `-- --host` para expor na rede Wi-Fi na porta `5173`).
- `"build": "tsc -b && vite build"` — Executa checagem estrita de tipos com TypeScript (`noEmit`) seguida do empacotamento otimizado em `dist/`.
- `"preview": "vite preview"` — Serve localmente o conteúdo compilado de `dist/`.

### 1.4. Arquivos de Configuração na Raiz e `public/`

- **`vite.config.ts`:** Configuração enxuta ativando apenas o plugin `@vitejs/plugin-react` (sem plugins externos de PWA ou divisão manual de chunks).
- **`tsconfig.json`:** Target `ES2020`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` e `noFallthroughCasesInSwitch: true` cobrindo `src/`.
- **`tailwind.config.js`:** Estende `fontFamily.sans` com `"Plus Jakarta Sans"` e mapeia 14 tokens semânticos de cor (`page`, `card`, `subtle`, `elevated`, `line`, `line-subtle`, `ink`, `ink-secondary`, `ink-muted`, `accent`, `accent-hover`, `accent-fg`, `accent-soft`, `accent-soft-ink`) apontando diretamente para CSS Variables (`var(--...)`).
- **`postcss.config.js`:** Habilita `tailwindcss` e `autoprefixer`.
- **`vercel.json`:** Regra única de rewrite SPA (`"source": "/(.*)"` → `"destination": "/index.html"`) para evitar erro 404 em rotas no deploy da Vercel.
- **`public/manifest.json`:** Manifesto Web App configurando `name: "Meus Gastos — Controle Pessoal"`, `short_name: "Meus Gastos"`, `display: "standalone"`, `orientation: "portrait"`, `start_url: "/"`, `background_color: "#F8FAFC"`, `theme_color: "#2563EB"`, `lang: "pt-BR"` e ícones `192x192` e `512x512` (`any maskable`).
- **`public/sw.js`:** Service Worker manual (`CACHE_NAME = 'meus-gastos-v2'`) com pré-cache básico de ativos estáticos e estratégia *Network-First com fallback para Cache* em requisições `GET`.
- **`index.html`:** Carrega a fonte `Plus Jakarta Sans` (pesos 400 a 800) via Google Fonts, define meta tags de PWA/iOS (`viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-touch-icon` 180x180) e executa um `<script>` síncrono no `<head>` para aplicar `data-theme` a partir do `localStorage` antes do primeiro paint.

---

## 2. Árvore de Arquivos e Arquitetura

```text
meu-controle-app/
├── .gitignore                             (~19 linhas)  Ignora node_modules, dist, .env e *.tsbuildinfo.
├── index.html                             (~48 linhas)  HTML raiz, meta tags iOS/PWA, Google Fonts e script anti-flash de tema.
├── package.json                           (~30 linhas)  Manifesto de dependências e scripts npm.
├── postcss.config.js                      (~6 linhas)   Configuração PostCSS (Tailwind + Autoprefixer).
├── tailwind.config.js                     (~40 linhas)  Fonte Plus Jakarta Sans e tokens semânticos ligados a CSS Variables.
├── tsconfig.json                          (~20 linhas)  Configuração TypeScript estrita.
├── vercel.json                            (~8 linhas)   Rewrite de SPA para hospedagem na Vercel.
├── vite.config.ts                         (~6 linhas)   Configuração padrão do Vite + React.
│
├── public/
│   ├── icon.svg                           (~13 linhas)  Ícone vetorial original da carteira.
│   ├── icon-192.png                       (binário)     Ícone PNG legado na raiz pública (192x192).
│   ├── icon-512.png                       (binário)     Ícone PNG legado na raiz pública (512x512).
│   ├── manifest.json                      (~26 linhas)  Web App Manifest para instalação Android/iOS/Desktop.
│   ├── sw.js                              (~29 linhas)  Service Worker com cache network-first.
│   └── icons/
│       ├── apple-touch-icon.png           (binário)     Ícone PNG sólido 180x180 otimizado para tela inicial do iPhone.
│       ├── icon-192.png                   (binário)     Ícone PNG 192x192 referenciado no manifest.json.
│       └── icon-512.png                   (binário)     Ícone PNG 512x512 referenciado no manifest.json.
│
└── src/
    ├── main.tsx                           (~19 linhas)  Ponto de entrada React + registro do Service Worker (/sw.js).
    ├── App.tsx                            (~355 linhas) Shell principal: sidebar desktop, bottom nav mobile, banner demo, toast e roteamento por abas.
    ├── index.css                          (~140 linhas) Definição das CSS Variables dos 4 temas, classes safe-area iOS e regra anti-zoom em inputs.
    ├── types.ts                           (~87 linhas)  Contratos e interfaces TypeScript globais do domínio financeiro.
    ├── vite-env.d.ts                      (~1 linha)    Referência de tipos do cliente Vite.
    │
    ├── components/
    │   ├── AjustesView.tsx                (~515 linhas) Tela "Ajustes": seletor visual de temas, planejamento mensal, validador de orçamento, gerenciador de regras e backup/reset.
    │   ├── AttachmentViewerModal.tsx      (~112 linhas) Modal em tela cheia para visualizar fotos/SVGs ou abrir/baixar PDFs anexados aos gastos.
    │   ├── CategoryIcon.tsx               (~42 linhas)  Mapeamento centralizado de ícones Lucide para categorias e meios de pagamento (incluindo Boleto).
    │   ├── CurrencyInput.tsx              (~82 linhas)  Input monetário brasileiro estilo banco digital (digitação em centavos com inputMode="numeric").
    │   ├── DashboardView.tsx              (~694 linhas) Tela "Início": seletor de mês/tema, card Hero, 3 cards resumo, barras semafóricas e 3 gráficos Recharts.
    │   ├── ExpenseModal.tsx               (~375 linhas) Modal/gaveta "+ Novo Gasto" / "Editar Gasto" com status Pago/A pagar e compressão/anexo de comprovante.
    │   ├── ExtratoView.tsx                (~455 linhas) Tela "Extrato": busca, filtros (status, categoria, comprovante), listagem diária, quitar em 1 toque e gatilho de importação.
    │   ├── ImportStatementModal.tsx       (~590 linhas) Fluxo completo de upload (.OFX/.CSV/.PDF), deduplicação, ordenação por confiança, aprendizado e accordion de ignorados.
    │   ├── InvestimentosView.tsx          (~1236 linhas) Tela "Investimentos" + Modal de Aporte: selo CDI/Selic, 4 gráficos, simulador de prazo e histórico com rendimento líquido.
    │   ├── MonthSelector.tsx              (~54 linhas)  Componente de navegação mensal (< Mês Ano >) com atalho "Voltar para hoje".
    │   └── ThemeQuickPicker.tsx           (~45 linhas)  Seletor compacto de bolinhas para alternar entre os 4 temas no topo/sidebar.
    │
    ├── data/
    │   └── initialData.ts                 (~318 linhas) Metadados dos 4 temas, categorias, meios de pagamento, atalhos de investimento e fábrica de dados demo (com SVG de conta ilustrativa).
    │
    ├── hooks/
    │   └── useFinanceStore.ts             (~395 linhas) Hook centralizador de estado da aplicação, sincronização com IndexedDB, revalidação de taxas e ações CRUD.
    │
    ├── services/
    │   ├── categorizer.ts                 (~465 linhas) Limpeza de descrições Itaú (extractMerchantKey), filtro de aplicações/saldos e motor de categorização em 4 níveis de prioridade.
    │   ├── ratesApi.ts                    (~75 linhas)  Integração HTTP com BrasilAPI (/taxas/v1) para buscar CDI e Selic com timeout de 8s e política de cache de 24h.
    │   ├── statementParser.ts             (~365 linhas) Parsers de arquivos OFX (SGML/XML + Latin1/UTF-8), CSV e PDF (pdfjs-dist) + geração de importHash determinístico.
    │   └── storage.ts                     (~305 linhas) Persistência no IndexedDB via localforage, migração automática retroativa (v2 -> v3) e exportação/importação de JSON.
    │
    └── utils/
        ├── attachments.ts                 (~98 linhas)  Compressão client-side de imagens via <canvas> (máx. 1200px, JPEG 0.75) e leitura validada de PDFs até 3 MB.
        ├── format.ts                      (~92 linhas)  Formatação de moeda BRL, datas sem bug de fuso horário, cabeçalhos "Hoje/Ontem" e cálculo de cor semafórica.
        └── investmentMath.ts              (~330 linhas) Motor matemático de renda fixa: contagem de dias úteis, tabela regressiva de IR, regra da Poupança, curva 12m e benchmark.
```

---

## 3. Modelos de Dados e Persistência Atual

### 3.1. Interfaces e Tipos Principais (`src/types.ts` na íntegra)

```ts
export type ThemeKey = 'azul' | 'roxo' | 'rosa' | 'pb';

export type CategoryKey = 'fixas' | 'rotina' | 'lazer';

export type PaymentMethod = 'Pix' | 'Débito' | 'Dinheiro' | 'Boleto';

export type ExpenseStatus = 'pago' | 'pendente';

export type YieldType = 'cdi' | 'selic' | 'poupanca' | 'prefixado' | 'nenhum';

export type TabKey = 'inicio' | 'extrato' | 'investimentos' | 'ajustes';

export type TrafficStatus = 'green' | 'yellow' | 'red';

export interface ExpenseAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
  category: CategoryKey;
  paymentMethod: PaymentMethod;
  status?: ExpenseStatus; // Padrão: 'pago'
  importHash?: string;
  attachment?: ExpenseAttachment;
}

export interface Investment {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: string; // Ex: CDB, Caixinha / Cofrinho, Tesouro Selic...
  institutionOrGoal: string; // Ex: CDB Itaú - Reserva
  yieldType?: YieldType; // Padrão retroativo: 'cdi'
  yieldPercent?: number; // Ex: 100 para 100% do CDI, ou taxa anual em % se prefixado
}

export interface RatesData {
  cdi: number; // % ao ano, ex: 11.15
  selic: number; // % ao ano, ex: 11.25
  updatedAt: string; // ISO string
  source: 'api' | 'manual' | 'fallback';
}

export type CategoryRulesMap = Record<string, CategoryKey>;

export type ConfidenceLevel = 'learned' | 'high' | 'low';

export interface CategorizationResult {
  category: CategoryKey;
  confidence: ConfidenceLevel;
  matchedRule?: string;
}

export interface MonthPlan {
  salary: number;
  investmentGoal: number;
  limits: Record<CategoryKey, number>;
}

export interface AppData {
  version: number;
  isDemoData: boolean;
  theme: ThemeKey;
  defaultPlan: MonthPlan;
  monthlyPlans: Record<string, MonthPlan>;
  expenses: Expense[];
  investments: Investment[];
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  rates?: RatesData;
}
```

### 3.2. Interfaces Auxiliares de Domínio (Serviços e Matemática)

Além de `src/types.ts`, três módulos definem contratos internos importantes:

```ts
// src/services/storage.ts
interface StoredConfig {
  defaultPlan: MonthPlan;
  monthlyPlans: Record<string, MonthPlan>; // chave no formato "YYYY-MM"
}

// src/services/statementParser.ts
export interface ParsedStatementItem {
  tempId: string;
  selected: boolean;
  autoIgnored: boolean;
  ignoreReason?: string;
  date: string; // YYYY-MM-DD
  description: string;
  rawDescription: string;
  merchantKey: string;
  amount: number;
  category: CategoryKey;
  confidence: ConfidenceLevel;
  matchedRule?: string;
  paymentMethod: PaymentMethod;
  importHash: string;
}

export interface StatementParseResult {
  format: 'OFX' | 'CSV' | 'PDF';
  items: ParsedStatementItem[];
  ignoredDuplicates: number;
}

// src/utils/investmentMath.ts
export interface InvestmentYieldSummary {
  principal: number;
  grossYield: number;
  irRatePercent: number;
  irTax: number;
  netYield: number;
  grossTotal: number;
  netTotal: number;
  businessDays: number;
  calendarDays: number;
  annualRatePercent: number;
}
```

### 3.3. Onde e Como Cada Dado é Salvo Hoje

1. **`IndexedDB` via `localforage` (`src/services/storage.ts`):**
   - **Banco (`name`):** `'meu-controle-app'`
   - **Object Store (`storeName`):** `'dados_financeiros'`
   - **Ordem de drivers:** `[localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE]`
   - **Chaves gravadas em paralelo (`Promise.all`) a cada alteração de estado:**
     - `'gastos'` → `Expense[]` (lista completa de gastos de todos os meses, incluindo o objeto `attachment` embutido quando presente).
     - `'investimentos'` → `Investment[]` (lista completa de aportes de todos os meses).
     - `'configuracoes'` → `{ defaultPlan: MonthPlan, monthlyPlans: Record<string, MonthPlan> }`.
     - `'tema'` → `ThemeKey` (`'azul' | 'roxo' | 'rosa' | 'pb'`).
     - `'isDemoData'` → `boolean` (indica se o banner de dados fictícios está ativo).
     - `'regras_categoria'` → `Record<string, CategoryKey>` (mapa `MERCHANT_KEY` → categoria aprendido nas importações).
     - `'regras_ignoradas'` → `string[]` (lista de `MERCHANT_KEY` marcados com *"Ignorar sempre"*).
     - `'taxas_mercado'` → `RatesData | null` (último CDI/Selic obtido da BrasilAPI ou editado manualmente, com `updatedAt`).
     - `'initialized_v2'` e `'initialized_v3'` → `boolean` (flags de controle de migração de esquema e atualização de dados demo).

2. **`localStorage` (`window.localStorage`):**
   - **Chave única ativa:** `'meu-controle-theme'` — espelha de forma síncrona o `ThemeKey` escolhido para que o script inline do `index.html` aplique `document.documentElement.setAttribute('data-theme', savedTheme)` antes do carregamento assíncrono do `IndexedDB`, evitando piscada de cor (FOUC).

3. **Formato e Tratamento de Anexos (`src/utils/attachments.ts`):**
   - **Armazenamento:** String **Base64 Data URL** (`data:image/jpeg;base64,...` ou `data:application/pdf;base64,...`) salva diretamente na propriedade `attachment.dataUrl` dentro do próprio objeto `Expense`. Não há store separada de `Blob` binário hoje.
   - **Imagens (`image/*`, `.jpg`, `.png`, `.webp`, `.heic`, `.bmp`):**
     - Carregadas em memória via `URL.createObjectURL(file)` + `new Image()`.
     - Redimensionadas proporcionalmente se largura ou altura passarem de **`1200px`** (`MAX_IMAGE_DIMENSION = 1200`).
     - Desenhadas em um `<canvas>` com fundo branco sólido (`#FFFFFF`, evitando fundo preto em PNGs transparentes) e convertidas via `canvas.toDataURL('image/jpeg', 0.75)` (qualidade `75%`, tipicamente ~60 KB a ~180 KB por foto).
   - **Arquivos PDF (`application/pdf`):**
     - Validados com trava rígida de tamanho máximo em **`3 MB`** (`MAX_PDF_BYTES = 3 * 1024 * 1024`).
     - Convertidos integralmente para Data URL Base64 via `FileReader.readAsDataURL(file)`.
   - **Backup JSON (`exportBackupJson` / `parseBackupFile`):**
     - Como os anexos já estão em string Base64 dentro de `Expense`, o arquivo `.json` exportado (`meus-gastos-backup-YYYY-MM-DD.json`) é autocontido: leva gastos + fotos/PDFs + investimentos + planos mensais + regras aprendidas/ignoradas + taxas + tema.

---

## 4. Mapa Completo de Telas, Componentes e Fluxos

### 4.1. Navegação Global e Shell (`App.tsx`)
- **Desktop (`>= md`):** Barra lateral esquerda fixa (`272px`) com logo, botão primário `+ Novo Gasto`, menu das 4 abas (`Início`, `Extrato`, `Investimentos`, `Ajustes`), seletor rápido de tema no rodapé e card informativo de privacidade.
- **Mobile (`< md`):** Cabeçalho fixo no topo (`pt-safe`) com logo e seletor rápido de tema + Barra de navegação inferior fixa (`pb-safe`) com 4 abas.
- ** elementos Globais:**
  - Botão flutuante (`FAB`) **`+ Novo Gasto`** sempre visível no canto inferior direito.
  - Banner superior condicional (`data.isDemoData === true`) com botão **"Limpar dados de exemplo e começar do zero"** (zera `expenses` e `investments`, mantendo `defaultPlan`) e botão `X` para apenas ocultar o aviso.
  - Sistema simples de notificações flutuantes (`toast`) no topo central (duração `3.5s`).

### 4.2. Tela 1 — `Início` (`DashboardView.tsx`)
- **Cabeçalho:** `MonthSelector` (`< Mês Ano >` + botão condicional *"Voltar para hoje"* quando fora do mês corrente) e `ThemeQuickPicker` (4 círculos de tema).
- **Card Principal (Hero):**
  - Estilizado com gradiente dinâmico do tema (`.hero-themed`).
  - **Regra de cálculo do "Disponível para gastar":**
    $$\text{Disponível} = \text{Salário} - \text{Meta de Investimento} - \text{Total Gasto no Mês}$$
    onde `Total Gasto no Mês` soma **tanto gastos `'pago'` quanto `'pendente'`**, protegendo o dinheiro já comprometido com contas a vencer.
  - Se houver contas `'pendente'` no mês (`pendingTotal > 0`), exibe selo translúcido *"Inclui R$ X ainda a pagar"*.
  - Barra horizontal de uso do orçamento livre (`totalSpent / max(salary - investmentGoal, 0)`) e badge/frase amigável de status semafórico (`<= 80%` verde, `80%–100%` amarelo, `< 0` disponível em vermelho).
- **3 Cards Compactos:**
  1. `Salário` (`plan.salary`)
  2. `Já gasto` (`totalSpent`, com subtítulo âmbar `R$ X a pagar` se houver pendentes)
  3. `Investido no mês` (soma dos aportes filtrados pelo `selectedMonth`; clicável para navegar direto à aba `Investimentos`).
- **Barras de Progresso por Categoria (`Contas Fixas`, `Rotina / Dia a Dia`, `Lazer`):**
  - Ícone, gasto atual vs. limite planejado (`R$ X de R$ Y`), pílula lateral indicando quanto falta ou quanto estourou, barra animada e percentual usado.
  - **Regra semafórica (`getTrafficStatus`):** Verde até `80%`, Amarelo de `80,01%` a `100%`, Vermelho acima de `100%` (ou qualquer gasto acima de zero se o limite for `0`).
- **3 Gráficos Recharts na Dashboard:**
  1. **Rosca (`PieChart`):** *"Para onde foi seu dinheiro"* — fatias com `cornerRadius={8}` e `paddingAngle={5}`, total gasto centralizado no miolo da rosca, tooltip customizado e legenda detalhada com ícone, valor em `R$` e `%`.
  2. **Barras Comparativas (`BarChart`):** *"Limite vs. Gasto"* — compara `Limite planejado` vs. `Já comprometido` por categoria, com tooltip em linguagem simples informando quanto sobra ou quanto passou do limite.
  3. **Barras Horizontais (`BarChart layout="vertical"`):** *"Como você pagou suas contas"* — distribuição mensal entre **Pix**, **Débito**, **Dinheiro** e **Boleto**, acompanhada de 4 mini-cards com ícone, percentual e total em `R$`.

### 4.3. Tela 2 — `Extrato` (`ExtratoView.tsx`)
- **Cabeçalho:** `MonthSelector`, botão primário **`Importar Extrato`** e contador resumido (`X gastos • R$ Y`).
- **Barra de Busca e Filtros Combináveis:**
  - Busca textual instantânea por `description` ou `paymentMethod`.
  - Filtro rápido de status: `Todos (N)`, `Pagos`, `A pagar (N)`.
  - Filtro de categoria/anexo: `Todas áreas`, `Contas Fixas`, `Rotina`, `Lazer` e `Com comprovante`.
- **Lista Agrupada por Dia:**
  - Cabeçalho diário amigável (`Hoje • DD/MM/AAAA`, `Ontem • DD/MM/AAAA` ou `Dia-da-semana • DD/MM/AAAA`) com subtotal do dia.
  - Cada item mostra ícone da categoria, descrição, tag âmbar **`A pagar`** (se `status === 'pendente'`), badge do meio de pagamento (`Pix`, `Débito`, `Dinheiro`, `Boleto`) e botão **`Comprovante`** (se houver `attachment`).
  - **Ação rápida de 1 toque:** Itens `'pendente'` exibem o botão verde **`Marcar pago`** (`markExpenseAsPaid`), quitando instantaneamente sem precisar abrir modal.
  - Botões de **Editar** (abre `ExpenseModal` preenchido) e **Excluir** (confirmação inline `Apagar / Não`, sem `window.confirm`).

### 4.4. Modal `+ Novo Gasto` / `Editar Gasto` (`ExpenseModal.tsx`)
- **Segmented Control no topo:** alterna entre **`Pago`** (padrão) e **`A pagar`** (ajustando rótulos como *"Data do gasto"* vs. *"Data de vencimento"*).
- **Campos:** `CurrencyInput` grande com foco automático, descrição curta (se vazia, assume o nome curto da categoria), seletor em grade de 3 botões para `Categoria`, seletor em grade `2x2` / `4 colunas` para `Forma de pagamento` (`Pix`, `Débito`, `Dinheiro`, `Boleto`), campo `date` (padrão hoje) e área clicável tracejada de **Anexo (Foto ou PDF)** com miniatura de pré-visualização, tamanho do arquivo otimizado e botões `Trocar` / `Remover`.

### 4.5. Modal Visualizador de Anexo (`AttachmentViewerModal.tsx`)
- Exibe metadados do gasto no topo (descrição, data, valor e tamanho do arquivo).
- Renderiza `<img>` centralizada para fotos/SVGs ou `<iframe>` (em telas `sm+`) + botão **`Abrir PDF`** em nova aba para documentos PDF, além de botão **`Baixar comprovante`**.

### 4.6. Pipeline de Importação de Extrato (`statementParser.ts`, `categorizer.ts` e `ImportStatementModal.tsx`)
1. **Leitura Multiformato (`statementParser.ts`):**
   - **Decodificação inteligente de texto (`decodeSmartBuffer`):** tenta `TextDecoder('utf-8', { fatal: true })`; se encontrar bytes inválidos (comum em arquivos `.ofx` e `.csv` do Itaú codificados em `ISO-8859-1` / `Windows-1252`), faz fallback automático para `iso-8859-1`, preservando acentuação.
   - **OFX (`.ofx` / `.qfx`):** suporta tanto OFX 1.x SGML (tags sem fechamento, padrão Itaú) quanto OFX 2.x XML; extrai `<STMTTRN>` (`<DTPOSTED>`, `<TRNAMT>`, `<MEMO>`, `<NAME>`, `<FITID>`) e filtra apenas saídas (`signedVal < 0`).
   - **CSV (`.csv` / `.txt`):** detecta automaticamente o delimitador (`;`, `,` ou `\t`), respeita aspas escapadas, localiza dinamicamente a coluna de data (`DD/MM/YYYY`, `DD/MM/YY`, `DD/MM`, `YYYY-MM-DD`) e a coluna monetária da direita para a esquerda (aceitando `-1.250,50`, `125,50-` ou `125,50 D`), filtrando apenas valores negativos.
   - **PDF (`.pdf`):** importa `pdfjs-dist` sob demanda, reconstrói linhas visuais agrupando fragmentos de texto pela coordenada vertical `Y` (tolerância `3.5pt`) ordenados por `X`, infere o ano no cabeçalho (`202\d`) e aplica expressão regular voltada ao layout de extratos do Itaú (`DD/MM` ou `DD/MM/YYYY` + descrição + valor negativo).
   - **Deduplicação (`importHash`):** usa `ofx:${fitId}` quando `<FITID>` está presente, ou hash determinístico (FNV-1a + DJB2) de `data|descricaoNormalizada|valor|#ocorrenciaNoArquivo`. Isso permite duas compras legítimas idênticas no mesmo dia dentro do mesmo arquivo, mas ignora ambas caso o mesmo extrato seja reenviado depois, exibindo o aviso *"X lançamentos já existentes foram ignorados"*.
2. **Limpeza de Chave, Filtro de Ignorados e Categorização por Prioridade (`categorizer.ts`):**
   - **`extractMerchantKey(raw)`:** converte para maiúsculas sem acentos (`NFD`), remove iterativamente prefixos bancários/adquirentes (`RSHOP-`, `PIX TRANSF `, `PIX QRS `, `COMPRA CARTAO `, `DEB AUT `, `INT PAG TIT `, `SISPAG `, `PAG*`, `MP *`, `EBN *`, `DL *`, `EC *`), remove datas (`DD/MM`, `DD/MM/YYYY`) e códigos numéricos de 4+ dígitos, mantendo até as 4 primeiras palavras significativas (ex.: `"RSHOP-AMAZON BR-15/11"` → `"AMAZON BR"`).
   - **Movimentações Internas Ignoradas (`checkIgnoredMovement`):** confronta primeiro `ignoredRules` do usuário e depois `IGNORED_PATTERNS` (`APLICACAO`, `SAIDA APLICACAO`, `RESGATE`, `RESG AUT`, `CDB`, `RDB`, `POUPANCA`, `TESOURO`, `RENDIMENTO`, `ESTORNO`, `SALDO DO DIA`, `TRANSF MESMA TITULARIDADE`, `DEPOSITO`, `IOF`). Itens detectados recebem `autoIgnored: true` e `selected: false`, indo para um **accordion recolhido no rodapé** do modal.
   - **Ordem estrita de prioridade (`categorizeExpense`):**
     1. **Prioridade 1 (`confidence: 'learned'`):** Regras salvas pelo usuário em `categoryRules` (match exato ou por palavra inteira com `merchantKey`).
     2. **Prioridade 2 (`confidence: 'high'` → `Contas Fixas`):** Padrões bancários de boletos, títulos, concessionárias, impostos e débito automático (`BOLETO`, `INT PAG TIT`, `PAG TITULO`, `DEB AUT`, `^DA\b`, `IPVA`, `IPTU`, `DARF`, `FATURA`).
     3. **Prioridade 3 (`confidence: 'high'`):** Dicionário com word boundaries (`\b`), avaliando primeiro assinaturas/contas em `Contas Fixas` (garantindo `AMAZON PRIME` antes de `AMAZON`), depois marketplaces compostos em `Lazer` (`MERCADO LIVRE` antes de `MERCADO`), seguidos de `Lazer` e `Rotina`.
     4. **Prioridade 4 (`confidence: 'low'` → `Rotina`):** Fallback para estabelecimentos desconhecidos.
3. **Experiência no Modal de Revisão (`ImportStatementModal.tsx`):**
   - Ordena automaticamente os itens `confidence: 'low'` no **topo da lista** com badge amarela **`Revisar`** (enquanto os demais exibem **`Aprendido`** ou **`Automático`**).
   - Ao trocar a categoria de um item, grava `merchantKey -> category` em `learnedRules` e propaga na hora para outros itens do mesmo estabelecimento presentes no mesmo extrato.
   - Botão **`Ignorar sempre`** em cada item ativo move o estabelecimento imediatamente para os ignorados e persiste em `ignoredRules`.

### 4.7. Tela 3 — `Investimentos` (`InvestimentosView.tsx`, `ratesApi.ts`, `investmentMath.ts`)
- **Selo de Taxas de Mercado (`ratesApi.ts`):**
  - Consulta automática a `https://brasilapi.com.br/api/taxas/v1` (timeout `8s`), extraindo `CDI` e `Selic`.
  - Cache no `IndexedDB` revalidado se tiver mais de `24h` (`TWENTY_FOUR_HOURS_MS`), com fallback offline (`CDI: 14,15%`, `Selic: 14,25%`), botão **`Atualizar taxas`** e editor manual retrátil.
- **Motor Matemático (`investmentMath.ts`):**
  - Conta **dias úteis** reais (segunda a sexta) entre a data do aporte e hoje (`252` dias úteis/ano) e **dias corridos** para enquadramento tributário:
    $$\text{Fator Bruto} = \left(1 + \frac{\text{Taxa Anual Efetiva}}{100}\right)^{\frac{\text{diasÚteis}}{252}}$$
  - **Poupança:** isenta de IR; rende `6,17% a.a.` quando `Selic > 8,5%` ou `70% da Selic` caso contrário.
  - **Renda Fixa Tributável (`cdi`, `selic`, `prefixado`):** desconta Imposto de Renda estimado pela tabela regressiva oficial (`22,5%` até 180 dias corridos, `20%` de 181 a 360, `17,5%` de 361 a 720, `15%` acima de 720 dias).
- **Componentes Visuais na Tela:**
  - Cards principais: **Valor líquido estimado hoje** (destacando `Total aplicado` e `+Rendimento líquido até hoje`) + card de progresso da **Meta mensal de investimento** no `selectedMonth`.
  - **4 Gráficos Recharts:**
    1. *Evolução do seu dinheiro em 12 meses* (`AreaChart` com degradê comparando curva líquida vs. linha tracejada do dinheiro parado).
    2. *Seus investimentos vs. Poupança* (`BarChart` comparando o lucro líquido em 1 ano entre `Parado`, `Poupança` e `Seus aportes`, com destaque em `R$` da vantagem sobre a Poupança).
    3. *Onde seu dinheiro está guardado* (`PieChart` rosca por instituição/objetivo).
    4. *Quanto você colocou vs. Quanto já rendeu* (`BarChart` horizontal empilhado somando `Aplicado` + `Rendimento` líquido de cada aporte).
  - **Simulador rápido de prazo:** alterna entre `1 mês` (21 d.u.), `6 meses` (126 d.u.) e `1 ano` (252 d.u.), mostrando rendimento bruto, IR estimado, ganho líquido e saldo final projetado.
  - **Histórico de aportes + Modal `+ Novo Investimento`** (embutido no próprio `InvestimentosView.tsx`) com 5 atalhos rápidos (*CDB Itaú 100% CDI*, *Caixinha 100% CDI*, *Tesouro Selic*, *Poupança*, *Personalizado*), seletor de índice e percentual editável.

### 4.8. Tela 4 — `Ajustes` (`AjustesView.tsx`)
- **Seletor Visual de Temas:** 4 cards com amostra de cor e aplicação instantânea.
- **Planejamento do Mês:** `CurrencyInput` para `Salário líquido`, `Meta mensal para guardar / investir` e limites das 3 categorias, salvos automaticamente a cada digitação.
- **Validador Visual em Tempo Real:** barra comparando `Limites + Meta` contra `Salário`, alertando em vermelho caso ultrapasse a renda ou mostrando a folga disponível em verde.
- **Gerenciador Recolhível de Regras de Importação:** exibe e permite excluir individualmente qualquer regra de `categoryRules` ou termo de `ignoredRules`.
- **Backup e Limpeza:** botões de **Exportar Backup (JSON)**, **Importar Backup (JSON)** e **Limpar dados de exemplo / Começar do zero** (com confirmação inline).

---

## 5. Gerenciamento de Estado, Temas e PWA (iPhone/Mobile)

### 5.1. Fluxo de Estado Global
- O aplicativo **não utiliza Context API nem bibliotecas externas de estado** (Redux/Zustand).
- Todo o estado vive concentrado no hook customizado **`useFinanceStore()`** (`src/hooks/useFinanceStore.ts`), instanciado uma única vez no componente raiz `App.tsx` e distribuído às 4 views e modais via **props explícitas**.
- **Ciclo de Hidratação e Persistência:**
  1. Na montagem inicial, `useState` inicia sincronamente com `createInitialDemoData(...)` para permitir renderização imediata.
  2. Um `useEffect` chama `loadAppData()` no `IndexedDB`, marca `hydratedRef.current = true` e substitui `data` pelos dados reais salvos (disparando em seguida a checagem de revalidação da BrasilAPI se necessário).
  3. Qualquer mutação subsequente em `data` aciona um `useEffect([data])` que persiste o snapshot completo no `IndexedDB` via `saveAppData(data)`.

### 5.2. Sistema dos 4 Temas Personalizáveis
- Controlado pelo atributo `data-theme` no elemento `<html>` (`'azul'`, `'roxo'`, `'rosa'`, `'pb'`).
- Em `src/index.css`, cada seletor `[data-theme='...']` redefine 19 variáveis CSS (`--bg-page`, `--bg-card`, `--text-primary`, `--accent`, `--accent-fg`, `--hero-from`, `--hero-to`, `--chart-grid`, etc.):
  - **Azul:** fundo `#F8FAFC`, cards `#FFFFFF`, acento `#2563EB`.
  - **Roxo:** fundo `#FAF7FF`, cards `#FFFFFF`, acento `#7C3AED`.
  - **Rosa:** fundo `#FFF8FC`, cards `#FFFFFF`, acento `#F261AC` (hover `#E04898`).
  - **Preto e Branco (`pb`):** modo escuro minimalista de alto contraste — fundo `#0A0A0A`, cards `#171717`, bordas `#262626`, texto e botões principais em `#FFFFFF` com texto interno preto `#0A0A0A` e `color-scheme: dark` para seletores nativos de data.
- Para elementos SVG do `Recharts` que exigem valores hexadecimais diretos, o objeto `THEME_MAP` (`src/data/initialData.ts`) fornece paletas coordenadas por tema (`categoryColors`, `investmentPalette`, `barGastoColor`, `barLimitColor`), mantendo os alertas semafóricos (verde/âmbar/vermelho) independentes e legíveis.

### 5.3. Otimizações Mobile e PWA para iPhone / Android
- **Tela cheia nativa:** `display: "standalone"` no `manifest.json` + `<meta name="apple-mobile-web-app-capable" content="yes" />`.
- **Sincronização dinâmica da barra de status:** `useFinanceStore` atualiza em tempo real `<meta name="theme-color">` e alterna `<meta name="apple-mobile-web-app-status-bar-style">` entre `'default'` (temas claros) e `'black-translucent'` (tema P&B).
- **Respeito à Dynamic Island / Notch e Home Indicator do iOS:** `viewport-fit=cover` combinado às classes utilitárias `.pt-safe` (`padding-top: env(safe-area-inset-top, 0px)`) no `<header>` mobile e `.pb-safe` (`padding-bottom: env(safe-area-inset-bottom, 0px)`) na barra de navegação inferior.
- **Prevenção de auto-zoom no Safari iOS:** regra global `input, select, textarea { font-size: 16px; }` em `@layer base` (`src/index.css`) reforçada por `text-base` nos campos de formulário.
- **Teclado numérico ergonômico:** `CurrencyInput` usa `inputMode="numeric"` com formatação automática de centavos e posicionamento do cursor sempre ao final.

---

## 6. Análise Crítica (Pontos Fracos e Preparação para Nuvem)

### 6.1. Problemas Estruturais, Acoplamento e Riscos de Bug Atuais

1. **Componentes de View excessivamente grandes e acoplados:**
   - **`InvestimentosView.tsx` (~1.236 linhas)** concentra em um único arquivo: barra de taxas + formulário manual de CDI/Selic, cards consolidados, 4 gráficos Recharts com tooltips customizados, simulador de prazo, listagem de histórico **e** o modal completo de criar/editar investimento (com 7 estados de formulário próprios).
   - **`DashboardView.tsx` (~694 linhas)** e **`ImportStatementModal.tsx` (~590 linhas)** também acumulam subcomponentes de gráficos e linhas de revisão que deveriam ser extraídos em componentes menores (`src/components/investments/*`, `src/components/dashboard/*`, `src/components/import/*`).

2. **Regravação integral de arrays e anexos Base64 embutidos nos gastos (`storage.ts`):**
   - Toda mutação em `data` (mesmo marcar 1 única conta como paga ou trocar o tema!) dispara `saveAppData(data)`, que reserializa e regrava o array **inteiro** de `expenses` no `IndexedDB`.
   - Como `Expense.attachment.dataUrl` guarda fotos e PDFs (até 3 MB cada, com ~33% de sobrecarga do Base64) **dentro do objeto `Expense`**, um usuário com 40–60 comprovantes PDF/foto terá dezenas de megabytes trafegando na memória React e sendo regravados no `IndexedDB` a cada clique. Em uma sincronização em nuvem, trafegar esse array inteiro seria inviável.

3. **Flash rápido de dados de exemplo (Demo Flash) antes da hidratação do `IndexedDB`:**
   - Em `useFinanceStore.ts`, `useState` inicializa com `createInitialDemoData(...)` enquanto `loadAppData()` roda assincronamente (~15–60ms). Para um usuário real que já limpou os exemplos e cadastrou seus dados, recarregar a página exibe por uma fração de segundo os valores fictícios (`R$ 1.800,00` e banner demo) antes dos dados reais aparecerem, pois `isLoaded` ainda não é usado no `App.tsx` para segurar a renderização com um skeleton discreto.

4. **IDs locais baseados em timestamp e ausência de metadados de sincronização:**
   - Os IDs são gerados como `` `exp-${Date.now()}-${random}` `` e os registros (`Expense`, `Investment`, `MonthPlan`) **não possuem** `createdAt`, `updatedAt`, `deletedAt` (soft-delete / tombstone) nem `userId`.
   - Sem `updatedAt` e `deletedAt`, é impossível sincronizar dois dispositivos (PC e celular) com segurança: se o usuário apagar um gasto no celular enquanto o PC estava aberto/offline, o gasto apagado ressuscitaria ao mesclar listas simples.

5. **Service Worker (`public/sw.js`) não faz precache dos bundles com hash do Vite:**
   - O `STATIC_ASSETS` lista apenas `'/'`, `'/index.html'`, `'/manifest.json'` e ícones, mas os arquivos JS/CSS gerados em `dist/assets/index-[hash].js` só entram no cache depois de requisitados em tempo de execução. Se o usuário atualizar o app e abri-lo em modo avião antes de navegar, pode ocorrer falha de carregamento de chunk (especialmente do chunk sob demanda do `pdfjs-dist`). Migrar para `vite-plugin-pwa` (Workbox) resolverá isso de forma definitiva.

6. **Tamanho do bundle inicial (`~758 KB` minificado / `~212 KB` gzip):**
   - `recharts` e todas as 4 abas são carregados ansiosamente no bundle inicial. Aplicar `React.lazy()` nas abas secundárias (`InvestimentosView`, `ImportStatementModal`, `AjustesView`) reduzirá drasticamente o tempo de abertura em redes móveis 4G.

### 6.2. Limitações Atuais de UX e Regras de Negócio

1. **Acoplamento entre `defaultPlan` e `monthlyPlans[selectedMonth]`:**
   - Ao editar o salário ou limites na aba `Ajustes`, `savePlanForMonth` sobrescreve simultaneamente o plano do `selectedMonth` **e** o `defaultPlan` global. Se o usuário receber um 13º ou renda extra em dezembro e alterar o salário daquele mês, todos os meses anteriores/futuros sem plano específico passarão a exibir o salário de dezembro.
2. **Ausência de contas fixas recorrentes automáticas:**
   - Contas mensais previsíveis (Aluguel, Internet, Academia, Streaming) precisam ser cadastradas ou importadas manualmente todo mês — ainda não existe uma opção *"Repetir todo mês"* que gere os lançamentos `'pendente'` automaticamente na virada do mês.
3. **Fórmula do "Disponível para gastar" quando o aporte real supera a meta:**
   - Hoje `DashboardView` calcula `salary - plan.investmentGoal - totalSpent`. Se a meta era guardar `R$ 200`, mas o usuário empolgou e investiu `R$ 500` naquele mês, os `R$ 300` extras já saíram da conta corrente para a corretora, mas continuam aparecendo como "Disponível para gastar" na tela inicial.
4. **Fragilidade natural do parser de PDF:**
   - Diferente de `.OFX` e `.CSV`, extratos em PDF variam conforme o template do banco (quebras de descrição em múltiplas linhas no PDF do Itaú podem não casar na regex de linha única).

---

### 6.3. Plano de Adaptação da Arquitetura para Nuvem + Login (Ex.: Supabase)

Para evoluir o `meu-controle-app` para sincronização multi-dispositivo (PC ↔ Celular) mantendo a velocidade instantânea (*Offline-First*) e sem perder os dados locais atuais:

1. **Modelagem Relacional Recomendada no Supabase (PostgreSQL + RLS `auth.uid() = user_id`):**
   - `profiles`: `id (uuid PK)`, `theme`, `default_salary`, `default_investment_goal`, `default_limits (jsonb)`, `updated_at`.
   - `monthly_plans`: `id (uuid)`, `user_id`, `month_key ('YYYY-MM')`, `salary`, `investment_goal`, `limits (jsonb)`, `updated_at`, `UNIQUE(user_id, month_key)`.
   - `expenses`: `id (uuid PK)`, `user_id`, `date`, `description`, `amount (numeric)`, `category`, `payment_method`, `status`, `import_hash`, `attachment_path`, `attachment_meta (jsonb)`, `created_at`, `updated_at`, `deleted_at` *(índice único parcial em `user_id, import_hash WHERE deleted_at IS NULL`)*.
   - `investments`: `id (uuid PK)`, `user_id`, `date`, `amount (numeric)`, `type`, `institution_or_goal`, `yield_type`, `yield_percent`, `created_at`, `updated_at`, `deleted_at`.
   - `import_rules`: `id (uuid PK)`, `user_id`, `merchant_key`, `rule_type ('category' | 'ignore')`, `category (nullable)`, `updated_at`, `deleted_at`, `UNIQUE(user_id, merchant_key)`.

2. **Separação dos Comprovantes para Object Storage (Supabase Storage):**
   - Substituir `attachment.dataUrl` Base64 embutido na tabela por:
     - **Localmente (`IndexedDB`):** uma store dedicada `anexos_blobs` guardando o `Blob` binário comprimido indexado por `attachmentId` (muito mais leve que Base64 e não regravado quando o usuário edita gastos).
     - **Na nuvem:** bucket privado `receipts/{user_id}/{expense_id}.jpg|.pdf` acessado via Signed URLs sob demanda apenas quando o usuário clicar em **`Comprovante`**.

3. **Refatoração da Camada `src/services/storage.ts` para Padrão *Offline-First + Sync Outbox*:**
   - Adotar **UUID v4** (`crypto.randomUUID()`) na criação local de qualquer gasto/investimento.
   - Em vez de regravar o snapshot inteiro em `useEffect([data])`, criar métodos granulares de repositório (`upsertExpense`, `softDeleteExpense`, `upsertInvestment`, `upsertPlan`, `upsertRule`) que:
     1. Gravam imediatamente no `IndexedDB` local com `updatedAt = new Date().toISOString()`.
     2. Enfileiram a operação em uma fila local `sync_outbox` no `IndexedDB`.
     3. Quando autenticado e online, um `syncEngine.ts` envia o `sync_outbox` em lote para o Supabase (`upsert`) e puxa apenas deltas (`WHERE updated_at > last_pulled_at`), além de assinar *Supabase Realtime* (ou sincronizar em `visibilitychange` / `focus`) para refletir no PC em segundos o gasto recém-lançado no celular.

4. **Fluxo Seguro de Migração no Primeiro Login (Sem Perda de Dados Locais):**
   - Permitir continuar usando sem conta (*modo local*) ou entrar via **Magic Link / Google / E-mail+Senha**.
   - No primeiro login em um aparelho que possua dados locais reais (`!isDemoData` e `expenses.length > 0 || investments.length > 0`), detectar esses registros locais, converter seus IDs legados (`exp-...`) para UUIDs determinísticos, subir os anexos existentes para o bucket `receipts` e fazer `upsert` inicial na conta da nuvem (usando `import_hash` para impedir duplicação caso o usuário faça login em dois aparelhos que tinham importado o mesmo extrato).
