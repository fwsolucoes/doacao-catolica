# Redação de dados financeiros no servidor (defesa contra URL direta) — Plano 4

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar a lacuna identificada nesta conversa — os Planos 1 e 3 escondem dados financeiros só na UI (componentes React), mas o loader continua devolvendo o JSON completo para o navegador, visível via aba Network/`.data`/URL direta. Este plano redige (zera) os campos financeiros **dentro do loader, no servidor**, antes do `return`, e bloqueia por completo as rotas de Sorteios/Mensagens para o perfil "Gestor de Relacionamento com Doadores" (pedido à parte, mesma sessão).

**Architecture:** Mesmo mecanismo de permissão já existente (`resolveProjectPermissions` de `~/infra/services/requireProjectPermission.ts`), mas aplicado dentro de cada loader para **substituir o valor por um "vazio" do mesmo tipo** (number → `0`, string pré-formatada em R$ → `""`, array 100% financeiro → `[]`) em vez de `null` — isso preserva o shape/tipo do retorno do loader sem exigir nenhuma mudança nos componentes React já existentes (que continuam escondendo a UI do mesmo jeito, agora sobre um dado já redigido). Para Sorteios/Mensagens, como o pedido foi "não precisam ser exibidos" (sem exigência de acesso parcial), a estratégia é bloquear a rota inteira com redirect, igual ao que já fizemos para Transferências/Métricas Shalom.

**Tech Stack:** React Router v7 (SSR), loaders/actions em `src/main/routes/`.

**Spec:** Discussão desta conversa (2026-11-27) — lista de 9 loaders com dado financeiro exposto no JSON + pedido de bloquear Sorteios/Mensagens para o perfil "Gestor de Relacionamento com Doadores".

## Global Constraints

- Nunca usar `null` para redigir um campo cujo tipo original não é nullable — sempre um "vazio" do MESMO TIPO, para não exigir mudança em nenhum componente consumidor.
- Nunca redigir campos não financeiros (contagens, nomes, datas, status) — só os que já escondemos na UI nos Planos 1/3.
- Sem suite de testes automatizada — verificação manual via `npm run dev` + aba Network do DevTools (não dá para usar `curl`, precisa de sessão autenticada) + bypass temporário em `src/infra/gateways/campaign.ts:277-281`.
- Sem `git commit` nos steps — o usuário revisa e commita manualmente.

## Review Focus

- Usuário com permissão total (owner/superuser) não pode ter nenhum campo zerado por engano — toda redação é condicionada a `canViewFinancial`/role, nunca incondicional.
- As 3 rotas de "relatório geral" fora de campanha (`route.donations.tsx`, `route.defaultersReport.tsx`, `route.monthlyDonorsReport.tsx`) não podem ser afetadas — já retornam `canViewFinancial: true` fixo por decisão de produto já tomada; este plano não mexe nelas de novo.
- O bloqueio de Sorteios/Mensagens não pode quebrar quem JÁ tem a permissão (ex. owner, ou colaborador com outro perfil) — só bloqueia quando `projectRole.name` bate exatamente com "gestor de relacionamento com doadores" (normalizado).
- `resolveProjectPermissions` é usado por ~10 chamadores diferentes já existentes — adicionar um campo novo ao retorno (`projectRole`) não pode quebrar nenhum deles (é só uma adição, não uma renomeação/remoção).
- Toda redação de array deve preservar a ORDEM e a CONTAGEM de itens — só altera o valor do campo financeiro de cada item, nunca remove itens do array (isso quebraria paginação/contadores que dependem do tamanho do array).

---

### Task 1: Expor `projectRole` em `resolveProjectPermissions` + guarda de bloqueio por perfil

**Files:**
- Modify: `src/infra/services/requireProjectPermission.ts`

**Interfaces:**
- Produces: `resolveProjectPermissions` passa a retornar também `projectRole: { name: string }` (além de `campaign`, `projectPermissions` que já existiam — chamadores existentes continuam funcionando, só ganham um campo extra que podem ignorar). Nova função `blockDonorRelationshipManagerAccess(adaptedRoute: RouteDTO, user: User): Promise<void>`, usada pelas Tasks 2–9.

- [ ] **Step 1: Editar o arquivo**

De:
```ts
async function resolveProjectPermissions(adaptedRoute: RouteDTO, user: User) {
  const campaign = await getCampaign.handle(adaptedRoute);
  const isOwner = user.accountId === campaign.accountId;
  const isSuperUser = user.id === SUPER_USER_ID;

  const projectPermissions =
    isOwner || isSuperUser
      ? [...PROJECT_ALL_PERMISSIONS]
      : (await getProjectPermissions.handle(adaptedRoute, campaign.id))
          .projectPermissions;

  return { campaign, projectPermissions };
}
```

Para:
```ts
async function resolveProjectPermissions(adaptedRoute: RouteDTO, user: User) {
  const campaign = await getCampaign.handle(adaptedRoute);
  const isOwner = user.accountId === campaign.accountId;
  const isSuperUser = user.id === SUPER_USER_ID;

  const permissions =
    isOwner || isSuperUser
      ? {
          projectRole: { name: "Administrador" },
          projectPermissions: [...PROJECT_ALL_PERMISSIONS] as string[],
        }
      : await getProjectPermissions.handle(adaptedRoute, campaign.id);

  return {
    campaign,
    projectRole: permissions.projectRole,
    projectPermissions: permissions.projectPermissions,
  };
}

const DONOR_RELATIONSHIP_MANAGER_ROLE_NAME = "gestor de relacionamento com doadores";

/**
 * Bloqueia rotas inteiras para o perfil "Gestor de Relacionamento com
 * Doadores" (ex.: Sorteios, Mensagens) — mesmo valor/normalização já usados
 * em `src/client/layouts/campaignLayout/components/sidebar/index.tsx` para
 * esconder o item de menu. Redireciona para o Dashboard da campanha.
 */
async function blockDonorRelationshipManagerAccess(
  adaptedRoute: RouteDTO,
  user: User,
) {
  const { campaign, projectRole } = await resolveProjectPermissions(
    adaptedRoute,
    user,
  );

  const isDonorRelationshipManager =
    projectRole.name.trim().toLowerCase() === DONOR_RELATIONSHIP_MANAGER_ROLE_NAME;

  if (isDonorRelationshipManager) {
    throw redirect(`/campaign/${campaign.id}/home`);
  }
}
```

- [ ] **Step 2: Atualizar o export final**

De:
```ts
export {
  requireProjectPermission,
  requireProjectPermissionApi,
  requireCampaignAdmin,
  resolveProjectPermissions,
};
```

Para:
```ts
export {
  requireProjectPermission,
  requireProjectPermissionApi,
  requireCampaignAdmin,
  resolveProjectPermissions,
  blockDonorRelationshipManagerAccess,
};
```

- [ ] **Step 3: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros (confirma que nenhum dos ~10 chamadores existentes de `resolveProjectPermissions` quebrou com o campo novo).

---

### Task 2: Redigir campos financeiros no loader compartilhado (`layout.campaignLayout.tsx`)

**Files:**
- Modify: `src/main/routes/layout.campaignLayout.tsx`

**Interfaces:**
- Consumes: `permissions.projectPermissions` já calculado neste loader.
- Produces: `overview`, `campaign.totalGoal`, `bannerTotalReceived`, `bannerTotalReceivedRaw` redigidos quando faltar `VIEW_FINANCIAL_METRICS` — consumidos por `CampaignBanner`, `kpi-cards.tsx`, `campaign-goal-card.tsx` (Plano 1), que já leem esses campos via `useRouteLoaderData`/`useLoaderData` e já escondem a UI com `<Can>`.
- Confirmado em `src/domain/gateways/campaignOverview.ts`: todos os campos de `CampaignOverviewData` são `number` ou `number | null` — "vazio" é `0`/`null` conforme a nullability original de cada campo (nunca introduzir `| null` num campo que hoje é só `number`).

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
  const [overview, metrics, whatsappSettings] = await Promise.all([
    getCampaignOverview.handle(adaptedRoute),
    isMonthlyType
      ? getPaymentMetrics.handle(bannerMetricsRoute)
      : Promise.resolve(null),
    getAccountWhatsappSettings.handle(adaptedRoute),
  ]);

  return {
    campaign,
    overview,
    ...permissions,
    isCampaignAdmin: isOwner || isSuperUser,
    isMonthlyType,
    bannerTotalReceived: metrics?.released ?? null,
    bannerTotalReceivedRaw: metrics?.releasedAmount ?? null,
    whatsappSettings,
  };
```

Para:
```tsx
  const [overview, metrics, whatsappSettings] = await Promise.all([
    getCampaignOverview.handle(adaptedRoute),
    isMonthlyType
      ? getPaymentMetrics.handle(bannerMetricsRoute)
      : Promise.resolve(null),
    getAccountWhatsappSettings.handle(adaptedRoute),
  ]);

  const canViewFinancial = permissions.projectPermissions.includes(
    "VIEW_FINANCIAL_METRICS",
  );

  return {
    campaign: {
      ...campaign,
      totalGoal: canViewFinancial ? campaign.totalGoal : null,
    },
    overview: canViewFinancial
      ? overview
      : {
          ...overview,
          totalRaised: 0,
          monthRaised: 0,
          previousMonthRaised: 0,
          growthPercentage: null,
          monthlyGoal: null,
          totalGoal: null,
          totalGoalProgressPercentage: null,
          monthlyGoalProgressPercentage: null,
          totalGoalRemaining: null,
          monthlyGoalRemaining: null,
          averageTicketMonth: 0,
          averageTicketPreviousMonth: 0,
          averageTicketVariationPercentage: null,
          oneTimeCustomers: 0,
          recurringCustomers: 0,
        },
    ...permissions,
    isCampaignAdmin: isOwner || isSuperUser,
    isMonthlyType,
    bannerTotalReceived: canViewFinancial ? (metrics?.released ?? null) : null,
    bannerTotalReceivedRaw: canViewFinancial
      ? (metrics?.releasedAmount ?? null)
      : null,
    whatsappSettings,
  };
```

Nota: `overview.supporters` e `overview.newSupportersLast7Days` **não** entram na redação — são contagens não financeiras, consumidas pelo card "Apoiadores" que continua sempre visível.

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Verificar manualmente no Network tab**

1. `npm run dev`, abrir `/campaign/:id/home` logado, DevTools → Network, recarregar (hard reload) — localizar a resposta do loader de `layout.campaignLayout` (procurar por `overview` ou `bannerTotalReceived` no corpo). Com permissão (dev libera tudo), valores reais aparecem.
2. Em `src/infra/gateways/campaign.ts:277-281`, trocar o array retornado para `PROJECT_ALL_PERMISSIONS.filter((p) => p !== "VIEW_FINANCIAL_METRICS")`, recarregar.
3. Repetir a inspeção — confirmar que `overview.totalRaised`/`monthRaised`/`monthlyGoal`/`averageTicketMonth`/etc. são `0`/`null`, `campaign.totalGoal` é `null`, `bannerTotalReceived`/`bannerTotalReceivedRaw` são `null` — mas `overview.supporters`/`newSupportersLast7Days` continuam com os valores reais.
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 3: Adicionar autenticação + redigir campos financeiros no loader do Dashboard (`route.campaign.home.tsx`)

**Files:**
- Modify: `src/main/routes/route.campaign.home.tsx`

**Interfaces:**
- Consumes: `AuthService.getAuthStorage`, `resolveProjectPermissions` (Task 1) — esta rota hoje **não tem nenhuma checagem**, nem de login (o parent `layout.campaignLayout.tsx` já barra usuário deslogado, mas por defesa em profundidade cada rota deve checar por conta própria, seguindo o padrão já usado em todas as outras rotas desta sessão).
- Confirmado em `src/domain/gateways/donationEvolution.ts`, `campaignActivity.ts`, `campaignBreakdowns.ts`: `evolution.days[]` tem `oneTimeAmount`/`recurringAmount`/`totalAmount: number`; `activity.recentDonations[].amount: number`, `activity.topDonors[].totalAmount: number`; `breakdowns.paymentMethods[].totalAmount: number`, `breakdowns.donationRanges` (array, card 100% financeiro); `breakdowns.donorProfile`/`conversionFunnel` **não são financeiros** (não mexer — consumidos por `DonorProfileCard`/`ConversionFunnelCard`, sempre visíveis).

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
import type { Route } from "./+types/route.campaign.home";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { getCampaignActivity } from "~/main/factories/campaignActivity/getCampaignActivityFactory";
import { getCampaignBreakdowns } from "~/main/factories/campaignBreakdowns/getCampaignBreakdownsFactory";
import { getCampaignOverview } from "~/main/factories/campaignOverview/getCampaignOverviewFactory";
import { getDonationEvolution } from "~/main/factories/donationEvolution/getDonationEvolutionFactory";
import { getCampaignRecurrence } from "~/main/factories/campaignRecurrence/getCampaignRecurrenceFactory";
import { CampaignHomePage } from "~/client/pages/campaignHome";

export async function loader(args: Route.LoaderArgs) {
  const route = await RouteAdapter.adaptRoute(args);

  const [overview, evolution, activity, breakdowns, recurrence] = await Promise.all([
    getCampaignOverview.handle(route),
    getDonationEvolution.handle(route),
    getCampaignActivity.handle(route),
    getCampaignBreakdowns.handle(route),
    getCampaignRecurrence.handle(route),
  ]);

  return { overview, evolution, activity, breakdowns, recurrence };
}
```

Para:
```tsx
import type { Route } from "./+types/route.campaign.home";
import { redirect } from "react-router";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getCampaignActivity } from "~/main/factories/campaignActivity/getCampaignActivityFactory";
import { getCampaignBreakdowns } from "~/main/factories/campaignBreakdowns/getCampaignBreakdownsFactory";
import { getCampaignOverview } from "~/main/factories/campaignOverview/getCampaignOverviewFactory";
import { getDonationEvolution } from "~/main/factories/donationEvolution/getDonationEvolutionFactory";
import { getCampaignRecurrence } from "~/main/factories/campaignRecurrence/getCampaignRecurrenceFactory";
import { CampaignHomePage } from "~/client/pages/campaignHome";

export async function loader(args: Route.LoaderArgs) {
  const route = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(route);
  if (!user) throw redirect("/sign-in");

  const [overview, evolution, activity, breakdowns, recurrence, { projectPermissions }] =
    await Promise.all([
      getCampaignOverview.handle(route),
      getDonationEvolution.handle(route),
      getCampaignActivity.handle(route),
      getCampaignBreakdowns.handle(route),
      getCampaignRecurrence.handle(route),
      resolveProjectPermissions(route, user),
    ]);

  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_METRICS");

  return {
    overview: canViewFinancial
      ? overview
      : {
          ...overview,
          totalRaised: 0,
          monthRaised: 0,
          previousMonthRaised: 0,
          growthPercentage: null,
          monthlyGoal: null,
          totalGoal: null,
          totalGoalProgressPercentage: null,
          monthlyGoalProgressPercentage: null,
          totalGoalRemaining: null,
          monthlyGoalRemaining: null,
          averageTicketMonth: 0,
          averageTicketPreviousMonth: 0,
          averageTicketVariationPercentage: null,
          oneTimeCustomers: 0,
          recurringCustomers: 0,
        },
    evolution: canViewFinancial ? evolution : { days: [] },
    activity: canViewFinancial
      ? activity
      : {
          recentDonations: activity.recentDonations.map((d) => ({ ...d, amount: 0 })),
          topDonors: activity.topDonors.map((d) => ({ ...d, totalAmount: 0 })),
        },
    breakdowns: canViewFinancial
      ? breakdowns
      : {
          ...breakdowns,
          paymentMethods: [],
          donationRanges: [],
        },
    recurrence,
  };
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Verificar manualmente no Network tab**

1. `npm run dev`, abrir `/campaign/:id/home` logado, DevTools → Network, recarregar — localizar a resposta do loader desta rota especificamente (não a do layout pai).
2. Em `src/infra/gateways/campaign.ts:277-281`, remover `"VIEW_FINANCIAL_METRICS"` do array, recarregar.
3. Confirmar: `overview.*` zerado como na Task 2, `evolution.days` é `[]`, `activity.recentDonations[].amount` e `activity.topDonors[].totalAmount` são `0` em todos os itens (mas `customerName`/`status`/`donationsCount` continuam), `breakdowns.paymentMethods`/`donationRanges` são `[]` (mas `donorProfile`/`conversionFunnel` continuam com os valores reais).
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 4: Redigir campos financeiros no loader de Embaixadores

**Files:**
- Modify: `src/main/routes/route.campaign.ambassadorsReport.tsx`

**Interfaces:**
- Consumes: `resolveProjectPermissions` (Task 1).

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
import type { Route } from "+/route.campaign.ambassadorsReport";
import { redirect } from "react-router";
import { AmbassadorsReportPage } from "~/client/pages/ambassadorsReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { getAmbassadorsDashboard } from "../factories/ambassadorsDashboard/getAmbassadorsDashboardFactory";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { listAmbassadorRegions } from "../factories/ambassadorRegion/listAmbassadorRegionsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const campaign = await getCampaign.handle(adaptedRoute);
  const showRegionFilter = campaign.accountId === 82948;

  const [dashboard, regions] = await Promise.all([
    getAmbassadorsDashboard.handle(adaptedRoute),
    showRegionFilter
      ? listAmbassadorRegions.handle(adaptedRoute)
      : Promise.resolve([]),
  ]);

  return { dashboard, regions, showRegionFilter };
}
```

Para:
```tsx
import type { Route } from "+/route.campaign.ambassadorsReport";
import { redirect } from "react-router";
import { AmbassadorsReportPage } from "~/client/pages/ambassadorsReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getAmbassadorsDashboard } from "../factories/ambassadorsDashboard/getAmbassadorsDashboardFactory";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { listAmbassadorRegions } from "../factories/ambassadorRegion/listAmbassadorRegionsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const campaign = await getCampaign.handle(adaptedRoute);
  const showRegionFilter = campaign.accountId === 82948;

  const [dashboard, regions, { projectPermissions }] = await Promise.all([
    getAmbassadorsDashboard.handle(adaptedRoute),
    showRegionFilter
      ? listAmbassadorRegions.handle(adaptedRoute)
      : Promise.resolve([]),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_REPORTS");

  return {
    dashboard: canViewFinancial
      ? dashboard
      : {
          ...dashboard,
          summary: { ...dashboard.summary, totalRecurringAmount: 0 },
          charts: {
            ...dashboard.charts,
            indicationsByDay: dashboard.charts.indicationsByDay.map((d) => ({
              ...d,
              totalAmount: 0,
            })),
            donationAmountRanges: [],
            paymentMethods: dashboard.charts.paymentMethods.map((m) => ({
              ...m,
              totalAmount: 0,
            })),
          },
          ambassadors: dashboard.ambassadors.map((a) => ({
            ...a,
            totalRecurringAmount: "",
          })),
        },
    regions,
    showRegionFilter,
  };
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Verificar manualmente no Network tab**

1. `npm run dev`, logar, DevTools → Network, acessar `/campaign/:id/ambassadors-report` — localizar a resposta do loader, conferir valores reais (dev libera tudo).
2. Em `src/infra/gateways/campaign.ts:277-281`, remover `"VIEW_FINANCIAL_REPORTS"`, recarregar.
3. Confirmar: `dashboard.summary.totalRecurringAmount` é `0`, `dashboard.charts.indicationsByDay[].totalAmount` é `0` em todos os itens, `dashboard.charts.donationAmountRanges` é `[]`, `dashboard.charts.paymentMethods[].totalAmount` é `0`, `dashboard.ambassadors[].totalRecurringAmount` é `""`.
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 5: Redigir campos financeiros no loader de Inadimplentes

**Files:**
- Modify: `src/main/routes/route.campaign.defaultersReport.tsx`

**Interfaces:**
- Consumes: `projectPermissions` já resolvido neste loader (não duplicar a chamada a `resolveProjectPermissions`).

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
  const [defaultingDonors, { projectPermissions }] = await Promise.all([
    getDefaultingDonors.handle(accountUuid, months),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  return {
    defaultingDonors,
    months,
    canViewFinancial: projectPermissions.includes("VIEW_FINANCIAL_REPORTS"),
    canExportFinancial: projectPermissions.includes("EXPORT_FINANCIAL_REPORTS"),
  };
```

Para:
```tsx
  const [defaultingDonors, { projectPermissions }] = await Promise.all([
    getDefaultingDonors.handle(accountUuid, months),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_REPORTS");

  return {
    defaultingDonors: canViewFinancial
      ? defaultingDonors
      : {
          ...defaultingDonors,
          totalPendingAmount: "",
          averageAmountPerDonor: "",
          averageMonthlyAmount: "",
          donors: defaultingDonors.donors.map((d) => ({
            ...d,
            pendingAmount: "",
            totalPaidAmount: "",
          })),
        },
    months,
    canViewFinancial,
    canExportFinancial: projectPermissions.includes("EXPORT_FINANCIAL_REPORTS"),
  };
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Verificar manualmente no Network tab**

1. `npm run dev`, logar, DevTools → Network, acessar `/campaign/:id/defaulters-report` — conferir valores reais.
2. Remover `"VIEW_FINANCIAL_REPORTS"` em `src/infra/gateways/campaign.ts:277-281`, recarregar.
3. Confirmar: `defaultingDonors.totalPendingAmount`/`averageAmountPerDonor`/`averageMonthlyAmount` são `""`, cada item de `defaultingDonors.donors[]` tem `pendingAmount`/`totalPaidAmount` como `""` (mas `totalPaidDonationsCount`/`unpaidDonationsCount`/`name` continuam).
4. Confirmar que a rota geral `/defaulters-report` (fora de campanha) não muda.
5. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 6: Redigir campos financeiros no loader de "Doações" (paymentStatements)

**Files:**
- Modify: `src/main/routes/route.campaign.donations.tsx`

**Interfaces:**
- Consumes: `canViewFinancial` já computado neste loader.

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
  return {
    metrics,
    payments,
    donors,
    summary,
    paymentMethods,
    campaigns: [] as Array<{ id: string; name: string }>,
    canViewFinancial: projectPermissions.includes("VIEW_FINANCIAL_REPORTS"),
    canExportFinancial: projectPermissions.includes("EXPORT_FINANCIAL_REPORTS"),
  };
```

Para:
```tsx
  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_REPORTS");

  return {
    metrics: canViewFinancial
      ? metrics
      : {
          ...metrics,
          released: "",
          releasedAmount: 0,
          receivedOnline: "",
          receivedOffline: "",
          pending: "",
          awaitingRelease: "",
          overdue: "",
          canceled: "",
        },
    payments: {
      ...payments,
      data: payments.data.map((payment) =>
        canViewFinancial ? payment : { ...payment, amount: "" },
      ),
    },
    donors,
    summary: canViewFinancial
      ? summary
      : {
          ...summary,
          averageTicketPeriod: "",
          variationPercentage: null,
          oneTimeDonationsAmount: "",
          recurringDonationsAmount: "",
          subscriptionsActiveAmount: "",
          subscriptionsCreatedInPeriodActiveAmount: "",
        },
    paymentMethods,
    campaigns: [] as Array<{ id: string; name: string }>,
    canViewFinancial,
    canExportFinancial: projectPermissions.includes("EXPORT_FINANCIAL_REPORTS"),
  };
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Verificar manualmente no Network tab**

1. `npm run dev`, logar, DevTools → Network, acessar `/campaign/:id/donations` — conferir valores reais.
2. Remover `"VIEW_FINANCIAL_REPORTS"` em `src/infra/gateways/campaign.ts:277-281`, recarregar.
3. Confirmar: `metrics.released`/`receivedOnline`/`receivedOffline`/`pending`/`awaitingRelease`/`overdue`/`canceled` são `""`, `metrics.releasedAmount` é `0`, `summary.averageTicketPeriod`/`oneTimeDonationsAmount`/`recurringDonationsAmount`/`subscriptionsActiveAmount`/`subscriptionsCreatedInPeriodActiveAmount` são `""`, `summary.variationPercentage` é `null`, `payments.data[].amount` é `""` em todos os itens.
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 7: Adicionar permissão + redigir campos financeiros no loader de "Recorrências" (donors)

**Files:**
- Modify: `src/main/routes/route.campaign.donors.tsx`

**Interfaces:**
- Consumes: `resolveProjectPermissions` (Task 1) — primeira vez usado nesta rota.

- [ ] **Step 1: Editar os imports**

De:
```tsx
import { AuthService } from "~/infra/services/authService";
import { getPageUrl } from "~/lib/getPageUrl";
```

Para:
```tsx
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getPageUrl } from "~/lib/getPageUrl";
```

- [ ] **Step 2: Editar o loader**

De:
```tsx
  const tab = adaptedRoute.query.tab ?? "recorrentes";

  const [summary, donors, oneTimeDonors] = await Promise.all([
    getDonorsSummary.handle(adaptedRoute),
    listRecurringDonors.handle(adaptedRoute),
    tab === "pontuais" ? listOneTimeDonors.handle(adaptedRoute) : null,
  ]);

  return {
    summary,
    donors,
    oneTimeDonors,
    currentUrl: getPageUrl(args.request).toString(),
  };
```

Para:
```tsx
  const tab = adaptedRoute.query.tab ?? "recorrentes";

  const [summary, donors, oneTimeDonors, { projectPermissions }] = await Promise.all([
    getDonorsSummary.handle(adaptedRoute),
    listRecurringDonors.handle(adaptedRoute),
    tab === "pontuais" ? listOneTimeDonors.handle(adaptedRoute) : null,
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_REPORTS");

  return {
    summary: canViewFinancial
      ? summary
      : { ...summary, totalRecurringAmount: 0, averageDonationAmount: 0 },
    donors: {
      ...donors,
      data: donors.data.map((donor) =>
        canViewFinancial ? donor : { ...donor, amount: 0 },
      ),
    },
    oneTimeDonors: oneTimeDonors
      ? {
          ...oneTimeDonors,
          data: oneTimeDonors.data.map((donor) =>
            canViewFinancial ? donor : { ...donor, amount: 0 },
          ),
        }
      : oneTimeDonors,
    currentUrl: getPageUrl(args.request).toString(),
  };
```

- [ ] **Step 3: Adicionar autenticação na action (achado à parte, fora do financeiro)**

A action deste arquivo (`updateRecurrence`/`generateUpcomingPayments`/`generatePaymentBooklet`/`disableRecurrence`/`enableRecurrence`/`linkAmbassador`) não checa login nenhum hoje — mesma classe de problema já corrigida em outras rotas nesta sessão. Corrigir junto, já que estamos no arquivo:

De:
```tsx
export async function action(args: Route.ActionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const { _action } = await DecodeRequestBodyAdapter.decode(
    adaptedRoute.request.clone(),
  );

  try {
    switch (_action) {
```

Para:
```tsx
export async function action(args: Route.ActionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const { _action } = await DecodeRequestBodyAdapter.decode(
    adaptedRoute.request.clone(),
  );

  try {
    switch (_action) {
```

- [ ] **Step 4: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 5: Verificar manualmente no Network tab**

1. `npm run dev`, logar, DevTools → Network, acessar `/campaign/:id/donors` (abas Recorrentes e Pontuais) — conferir valores reais.
2. Remover `"VIEW_FINANCIAL_REPORTS"` em `src/infra/gateways/campaign.ts:277-281`, recarregar as duas abas.
3. Confirmar: `summary.totalRecurringAmount`/`averageDonationAmount` são `0`, `donors.data[].amount` é `0` em todos os itens (aba Recorrentes), `oneTimeDonors.data[].amount` é `0` em todos os itens (aba Pontuais).
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 8: Redigir campos financeiros no loader de "Doadores sem contribuição"

**Files:**
- Modify: `src/main/routes/route.campaign.donorsWithoutDonationReport.tsx`

**Interfaces:**
- Consumes: `resolveProjectPermissions` (Task 1) — primeira vez usado nesta rota.

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
import type { Route } from "+/route.campaign.donorsWithoutDonationReport";
import { redirect } from "react-router";
import { DonorsWithoutDonationReportPage } from "~/client/pages/donorsWithoutDonationReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getRegistrationsWithoutDonations } from "../factories/registrationsWithoutDonations/getRegistrationsWithoutDonationsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const campaign = await getCampaign.handle(adaptedRoute);
  const accountUuid = String(campaign.apiDonationPublicId ?? campaign.id);

  const registrationsWithoutDonations = await getRegistrationsWithoutDonations.handle(
    adaptedRoute,
    { accountUuid },
  );

  return { registrationsWithoutDonations };
}
```

Para:
```tsx
import type { Route } from "+/route.campaign.donorsWithoutDonationReport";
import { redirect } from "react-router";
import { DonorsWithoutDonationReportPage } from "~/client/pages/donorsWithoutDonationReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getRegistrationsWithoutDonations } from "../factories/registrationsWithoutDonations/getRegistrationsWithoutDonationsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const campaign = await getCampaign.handle(adaptedRoute);
  const accountUuid = String(campaign.apiDonationPublicId ?? campaign.id);

  const [registrationsWithoutDonations, { projectPermissions }] = await Promise.all([
    getRegistrationsWithoutDonations.handle(adaptedRoute, { accountUuid }),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_REPORTS");

  return {
    registrationsWithoutDonations: {
      ...registrationsWithoutDonations,
      summary: {
        ...registrationsWithoutDonations.summary,
        monthlyPotentialAmount: canViewFinancial
          ? registrationsWithoutDonations.summary.monthlyPotentialAmount
          : "",
      },
      registrations: registrationsWithoutDonations.registrations.map((registration) =>
        canViewFinancial ? registration : { ...registration, chosenAmount: "" },
      ),
    },
  };
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Verificar manualmente no Network tab**

1. `npm run dev`, logar, DevTools → Network, acessar `/campaign/:id/donors-without-donation-report` — conferir valores reais.
2. Remover `"VIEW_FINANCIAL_REPORTS"` em `src/infra/gateways/campaign.ts:277-281`, recarregar.
3. Confirmar: `registrationsWithoutDonations.summary.monthlyPotentialAmount` é `""`, todo `registrations[].chosenAmount` é `""`.
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 9: Redigir campos financeiros no loader de "Doações Mês a Mês"

**Files:**
- Modify: `src/main/routes/route.campaign.monthlyDonorsReport.tsx`

**Interfaces:**
- Consumes: `canViewFinancial` já computado neste loader (não duplicar `resolveProjectPermissions`).

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
  const [monthlyDonors, { projectPermissions }] = await Promise.all([
    getMonthlyDonors.handle(adaptedRoute, { projectId }),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  return {
    monthlyDonors,
    canViewFinancial: projectPermissions.includes("VIEW_FINANCIAL_REPORTS"),
    canExportFinancial: projectPermissions.includes("EXPORT_FINANCIAL_REPORTS"),
  };
```

Para:
```tsx
  const [monthlyDonors, { projectPermissions }] = await Promise.all([
    getMonthlyDonors.handle(adaptedRoute, { projectId }),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_REPORTS");

  return {
    monthlyDonors: canViewFinancial
      ? monthlyDonors
      : {
          ...monthlyDonors,
          donors: monthlyDonors.donors.map((donor) => ({
            ...donor,
            monthlyAmounts: Object.fromEntries(
              Object.keys(donor.monthlyAmounts).map((month) => [month, ""]),
            ),
            totalAmount: "",
          })),
        },
    canViewFinancial,
    canExportFinancial: projectPermissions.includes("EXPORT_FINANCIAL_REPORTS"),
  };
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 3: Verificar manualmente no Network tab**

1. `npm run dev`, logar, DevTools → Network, acessar `/campaign/:id/monthly-donors-report` — conferir valores reais.
2. Remover `"VIEW_FINANCIAL_REPORTS"` em `src/infra/gateways/campaign.ts:277-281`, recarregar.
3. Confirmar: todo valor dentro de `monthlyAmounts` (todas as chaves de mês) e todo `totalAmount` são `""`.
4. Confirmar que a rota geral `/monthly-donors-report` (fora de campanha) não muda.
5. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 10: Bloquear Sorteios para o perfil "Gestor de Relacionamento com Doadores"

**Files:**
- Modify: `src/main/routes/route.campaign.raffles.tsx`
- Modify: `src/main/routes/route.campaign.raffleTickets.tsx`
- Modify: `src/main/routes/route.campaign.rafflesHowItWorks.tsx`

**Interfaces:**
- Consumes: `blockDonorRelationshipManagerAccess` (Task 1).

- [ ] **Step 1: Editar `route.campaign.raffles.tsx`**

De:
```tsx
import { AuthService } from "~/infra/services/authService";
import { createRaffle } from "../factories/raffle/createRaffleFactory";
import { listRaffles } from "../factories/raffle/listRafflesFactory";
import { updateRaffle } from "../factories/raffle/updateRaffleFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const raffles = await listRaffles.handle(adaptedRoute);
  return { raffles };
}
```

Para:
```tsx
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { createRaffle } from "../factories/raffle/createRaffleFactory";
import { listRaffles } from "../factories/raffle/listRafflesFactory";
import { updateRaffle } from "../factories/raffle/updateRaffleFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  const raffles = await listRaffles.handle(adaptedRoute);
  return { raffles };
}
```

- [ ] **Step 2: Editar `route.campaign.raffleTickets.tsx`**

De:
```tsx
import type { Route } from "+/route.campaign.raffleTickets";
import { redirect } from "react-router";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RaffleTicketsPage } from "~/client/pages/raffleTickets";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { listRaffleTickets } from "../factories/raffle/listRaffleTicketsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  return await listRaffleTickets.handle(adaptedRoute);
}
```

Para:
```tsx
import type { Route } from "+/route.campaign.raffleTickets";
import { redirect } from "react-router";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RaffleTicketsPage } from "~/client/pages/raffleTickets";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { listRaffleTickets } from "../factories/raffle/listRaffleTicketsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  return await listRaffleTickets.handle(adaptedRoute);
}
```

- [ ] **Step 3: Editar `route.campaign.rafflesHowItWorks.tsx`**

Esta rota não tem loader hoje (só renderiza uma página estática). Precisa adicionar um loader só para o bloqueio:

De:
```tsx
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RafflesHowItWorksPage } from "~/client/pages/rafflesHowItWorks";

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function RafflesHowItWorksRoute() {
  return <RafflesHowItWorksPage />;
}
```

Para:
```tsx
import { redirect } from "react-router";
import type { Route } from "+/route.campaign.rafflesHowItWorks";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RafflesHowItWorksPage } from "~/client/pages/rafflesHowItWorks";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  return null;
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function RafflesHowItWorksRoute() {
  return <RafflesHowItWorksPage />;
}
```

Nota: confirme o nome exato do tipo gerado (`+/route.campaign.rafflesHowItWorks`) rodando `npm run typecheck` depois — o React Router gera esse tipo automaticamente a partir do path registrado em `src/routes.ts`; se o import do tipo falhar, rode `react-router typegen` (já incluso no script `typecheck`) antes de tentar de novo.

- [ ] **Step 4: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 5: Verificar manualmente**

1. `npm run dev`, logar com um usuário "Gestor de Relacionamento com Doadores" (ou simular: em `src/infra/gateways/campaign.ts:277-281`, trocar `projectRole: { name: "Administrador" }` por `projectRole: { name: "Gestor de Relacionamento com Doadores" }` temporariamente).
2. Acessar diretamente `/campaign/:id/raffles`, `/campaign/:id/raffles/:raffleId/tickets` (qualquer id), `/campaign/:id/raffles/how-it-works` — confirmar redirect para `/campaign/:id/home` nas três.
3. Reverter o bypass em `campaign.ts`.
4. Com permissão normal (bypass revertido), confirmar que as três rotas continuam acessíveis normalmente.

---

### Task 11: Bloquear Mensagens para o perfil "Gestor de Relacionamento com Doadores"

**Files:**
- Modify: `src/main/routes/route.campaign.messageRules.tsx`
- Modify: `src/main/routes/route.campaign.metaTemplates.tsx`
- Modify: `src/main/routes/route.campaign.metaTemplates.new.tsx`
- Modify: `src/main/routes/route.campaign.metaTemplates.edit.tsx`
- Modify: `src/main/routes/route.campaign.notifications.tsx`

**Interfaces:**
- Consumes: `blockDonorRelationshipManagerAccess` (Task 1).

- [ ] **Step 1: Editar `route.campaign.messageRules.tsx`**

De:
```tsx
import { AuthService } from "~/infra/services/authService";
import { createNotificationSetting } from "../factories/notificationSetting/createNotificationSettingFactory";
import { listNotificationSettings } from "../factories/notificationSetting/listNotificationSettingsFactory";
import { deleteNotificationSetting } from "../factories/notificationSetting/deleteNotificationSettingFactory";
import { toggleNotificationSetting } from "../factories/notificationSetting/toggleNotificationSettingFactory";
import { updateNotificationSetting } from "../factories/notificationSetting/updateNotificationSettingFactory";
import { getAccountWhatsappSettings } from "../factories/whatsapp/getAccountWhatsappSettingsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const notificationSettings =
    await listNotificationSettings.handle(adaptedRoute);
  const whatsappSettings = await getAccountWhatsappSettings.handle(adaptedRoute);
  return { notificationSettings, whatsappSettings };
```

Para:
```tsx
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { createNotificationSetting } from "../factories/notificationSetting/createNotificationSettingFactory";
import { listNotificationSettings } from "../factories/notificationSetting/listNotificationSettingsFactory";
import { deleteNotificationSetting } from "../factories/notificationSetting/deleteNotificationSettingFactory";
import { toggleNotificationSetting } from "../factories/notificationSetting/toggleNotificationSettingFactory";
import { updateNotificationSetting } from "../factories/notificationSetting/updateNotificationSettingFactory";
import { getAccountWhatsappSettings } from "../factories/whatsapp/getAccountWhatsappSettingsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  const notificationSettings =
    await listNotificationSettings.handle(adaptedRoute);
  const whatsappSettings = await getAccountWhatsappSettings.handle(adaptedRoute);
  return { notificationSettings, whatsappSettings };
```

(leia o restante do arquivo real antes de editar — esta troca é só do trecho do loader; o resto do arquivo, incluindo a action, permanece igual.)

- [ ] **Step 2: Editar `route.campaign.metaTemplates.tsx`**

De:
```tsx
import { redirect, type LoaderFunctionArgs } from "react-router";
import { AuthService } from "~/infra/services/authService";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { listWhatsappTemplates } from "../factories/whatsappTemplates/listWhatsappTemplatesFactory";
import { MetaTemplatesPage } from "~/client/pages/metaTemplates";

export async function loader(args: LoaderFunctionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  const templates = await listWhatsappTemplates.handle(adaptedRoute);
  return { templates };
}
```

Para:
```tsx
import { redirect, type LoaderFunctionArgs } from "react-router";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { listWhatsappTemplates } from "../factories/whatsappTemplates/listWhatsappTemplatesFactory";
import { MetaTemplatesPage } from "~/client/pages/metaTemplates";

export async function loader(args: LoaderFunctionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);
  const templates = await listWhatsappTemplates.handle(adaptedRoute);
  return { templates };
}
```

- [ ] **Step 3: Editar `route.campaign.metaTemplates.new.tsx`**

De:
```tsx
import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AuthService } from "~/infra/services/authService";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { createWhatsappTemplate } from "../factories/whatsappTemplates/createWhatsappTemplateFactory";
import { NewMetaTemplatePage } from "~/client/pages/metaTemplates/new";

export async function loader(args: LoaderFunctionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  return {};
}
```

Para:
```tsx
import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { createWhatsappTemplate } from "../factories/whatsappTemplates/createWhatsappTemplateFactory";
import { NewMetaTemplatePage } from "~/client/pages/metaTemplates/new";

export async function loader(args: LoaderFunctionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);
  return {};
}
```

- [ ] **Step 4: Editar `route.campaign.metaTemplates.edit.tsx`**

De:
```tsx
import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AuthService } from "~/infra/services/authService";
import { DecodeRequestBodyAdapter } from "~/infra/adapters/decodeRequestBodyAdapter";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { getWhatsappTemplate } from "../factories/whatsappTemplates/getWhatsappTemplateFactory";
import { updateWhatsappTemplate } from "../factories/whatsappTemplates/updateWhatsappTemplateFactory";
import { updateWhatsappTemplateVariable } from "../factories/whatsappTemplates/updateWhatsappTemplateVariableFactory";
import { createWhatsappTemplateVariable } from "../factories/whatsappTemplates/createWhatsappTemplateVariableFactory";
import { deleteWhatsappTemplateVariable } from "../factories/whatsappTemplates/deleteWhatsappTemplateVariableFactory";
import { createWhatsappTemplateButton } from "../factories/whatsappTemplates/createWhatsappTemplateButtonFactory";
import { updateWhatsappTemplateButton } from "../factories/whatsappTemplates/updateWhatsappTemplateButtonFactory";
import { deleteWhatsappTemplateButton } from "../factories/whatsappTemplates/deleteWhatsappTemplateButtonFactory";
import { updateWhatsappTemplateHeader } from "../factories/whatsappTemplates/updateWhatsappTemplateHeaderFactory";
import { EditMetaTemplatePage } from "~/client/pages/metaTemplates/edit";

export async function loader(args: LoaderFunctionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  const template = await getWhatsappTemplate.handle(adaptedRoute);
  return { template };
}
```

Para:
```tsx
import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { DecodeRequestBodyAdapter } from "~/infra/adapters/decodeRequestBodyAdapter";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { getWhatsappTemplate } from "../factories/whatsappTemplates/getWhatsappTemplateFactory";
import { updateWhatsappTemplate } from "../factories/whatsappTemplates/updateWhatsappTemplateFactory";
import { updateWhatsappTemplateVariable } from "../factories/whatsappTemplates/updateWhatsappTemplateVariableFactory";
import { createWhatsappTemplateVariable } from "../factories/whatsappTemplates/createWhatsappTemplateVariableFactory";
import { deleteWhatsappTemplateVariable } from "../factories/whatsappTemplates/deleteWhatsappTemplateVariableFactory";
import { createWhatsappTemplateButton } from "../factories/whatsappTemplates/createWhatsappTemplateButtonFactory";
import { updateWhatsappTemplateButton } from "../factories/whatsappTemplates/updateWhatsappTemplateButtonFactory";
import { deleteWhatsappTemplateButton } from "../factories/whatsappTemplates/deleteWhatsappTemplateButtonFactory";
import { updateWhatsappTemplateHeader } from "../factories/whatsappTemplates/updateWhatsappTemplateHeaderFactory";
import { EditMetaTemplatePage } from "~/client/pages/metaTemplates/edit";

export async function loader(args: LoaderFunctionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);
  const template = await getWhatsappTemplate.handle(adaptedRoute);
  return { template };
}
```

- [ ] **Step 5: Editar `route.campaign.notifications.tsx`**

De:
```tsx
import type { Route } from "+/route.campaign.notifications";
import { redirect } from "react-router";
import { CampaignNotificationsPage } from "~/client/pages/campaignNotifications";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { listSentNotifications } from "../factories/sentNotification/listSentNotificationsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const notifications = await listSentNotifications.handle(adaptedRoute);
  return { notifications };
}
```

Para:
```tsx
import type { Route } from "+/route.campaign.notifications";
import { redirect } from "react-router";
import { CampaignNotificationsPage } from "~/client/pages/campaignNotifications";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { listSentNotifications } from "../factories/sentNotification/listSentNotificationsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  const notifications = await listSentNotifications.handle(adaptedRoute);
  return { notifications };
}
```

- [ ] **Step 6: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 7: Verificar manualmente**

1. Com o bypass de `projectRole.name` descrito na Task 10 (simular "Gestor de Relacionamento com Doadores"), acessar diretamente `/campaign/:id/message-rules`, `/campaign/:id/meta-templates`, `/campaign/:id/meta-templates/new`, `/campaign/:id/notifications` — confirmar redirect para `/campaign/:id/home` em todas.
2. Reverter o bypass, confirmar que as rotas continuam acessíveis normalmente para outros perfis.

---

### Task 12: Revisão final de todo o Plano 4

**Files:** nenhum arquivo novo — task de verificação ponta-a-ponta.

- [ ] **Step 1: Teste completo com permissão negada (financeiro)**

1. Em `src/infra/gateways/campaign.ts:277-281`, trocar o array retornado para `PROJECT_ALL_PERMISSIONS.filter((p) => !["VIEW_FINANCIAL_METRICS", "VIEW_FINANCIAL_REPORTS", "EXPORT_FINANCIAL_REPORTS"].includes(p))`.
2. `npm run dev`, navegar por Dashboard, Embaixadores, Inadimplentes, Doações, Recorrências, Doadores sem contribuição, Doações Mês a Mês — para cada uma, abrir a aba Network e confirmar que o JSON do loader já vem com os campos financeiros zerados (não só a tela escondendo).
3. Confirmar que as 3 rotas gerais fora de campanha continuam retornando valores reais (não afetadas).

- [ ] **Step 2: Teste completo com perfil "Gestor de Relacionamento com Doadores" (Sorteios/Mensagens)**

1. Trocar `projectRole: { name: "Administrador" }` por `projectRole: { name: "Gestor de Relacionamento com Doadores" }` em `src/infra/gateways/campaign.ts:277-281`.
2. Confirmar redirect para o Dashboard ao acessar diretamente as 8 rotas das Tasks 10–11.

- [ ] **Step 3: Teste completo com todas as permissões**

Reverter `src/infra/gateways/campaign.ts` com `git checkout src/infra/gateways/campaign.ts`, `npm run dev`, navegar por todas as telas — tudo deve voltar a aparecer como antes deste plano, sem nenhum campo zerado indevidamente.

- [ ] **Step 4: Rodar typecheck final**

Run: `npm run typecheck`
Expected: sem erros.

Nenhum commit nesta task.
