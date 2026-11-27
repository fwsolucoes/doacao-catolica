# Ocultar dados financeiros do perfil "Gestor de relacionamento com doadores" — Plano 3 (Relatórios + exportações)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Completar a auditoria de permissões financeiras cobrindo a tela "Relatórios" (Embaixadores, Inadimplentes, Doações, Recorrências, Doadores sem contribuição, Doações Mês a Mês) e fechar a falha crítica dos 6 endpoints de exportação sem autenticação nenhuma, encontrada durante a auditoria original.

**Architecture:** Mesmo mecanismo do Plano 1 (`<Can permission="...">` de `~/client/components/can`, hook `useCampaignLayout().isPermissionGranted(...)`), com uma exceção importante: três páginas de relatório (`defaultersReport`, `paymentStatements`, `monthlyDonorsReport`) são **compartilhadas** entre uma rota dentro da campanha e uma rota de "relatório geral" fora de qualquer campanha (`route.defaultersReport.tsx`, `route.donations.tsx`, `route.monthlyDonorsReport.tsx`, montadas sob `layout.portalLayout.tsx`, nunca sob `layout.campaignLayout.tsx`). Nessas três, `useCampaignLayout()` chamado direto no componente quebraria a visão geral (o hook lança erro fora do `CampaignLayoutProvider`). Por isso, para essas três, a permissão é resolvida no loader de cada rota (`canViewFinancial: boolean` computado via `resolveProjectPermissions` na rota de campanha, fixo em `true` na rota geral — fora do escopo desta auditoria, preserva o comportamento atual) e lida via `useLoaderData`, não via hook.

Já aplicado nesta sessão (antes deste documento), fora dos Tasks abaixo: os 6 endpoints `api.campaign.*Export.ts` já receberam `AuthService.getAuthStorage` + `requireProjectPermissionApi(..., "EXPORT_FINANCIAL_REPORTS")` (ver `src/infra/services/requireProjectPermission.ts`).

**Tech Stack:** React Router v7 (SSR), React 19, Tailwind v4, `<Can>`/`useCampaignLayout` já existentes (Plano 1).

**Spec:** Relatório de auditoria entregue nesta conversa (2026-11-26) + achados adicionais dos forks de pesquisa desta sessão.

## Global Constraints

- Ocultação sempre por renderização condicional — nunca CSS.
- Nenhuma tela deixa de ser acessível — só o conteúdo financeiro específico é ocultado.
- Sem `useState` novo para isso.
- **Nunca chamar `useCampaignLayout()` direto em `defaultersReport/index.tsx`, `paymentStatements/*` ou `monthlyDonorsReport/index.tsx`** — essas três são renderizadas também fora do `CampaignLayoutProvider` (visão geral entre campanhas). Usar sempre `canViewFinancial` vindo do loader nessas três.
- Sem suite de testes automatizada — verificação manual via `npm run dev` + bypass temporário em `src/infra/gateways/campaign.ts:277-281` (remover a permissão do array, testar, reverter com `git checkout`).
- Sem `git commit` nos steps — o usuário revisa e commita manualmente.

## Review Focus

- As 3 páginas compartilhadas (Inadimplentes, Doações, Doações Mês a Mês) continuam funcionando na rota geral (`/defaulters-report`, `/donations`, `/monthly-donors-report`, fora de `/campaign/:id/...`) sem lançar `useCampaignLayout must be used within a CampaignLayoutProvider`.
- `MetricCard`/cards com `breakdown` vazio não deixam separador/traço órfão quando todos os itens do breakdown somem.
- Tabelas com coluna removida mantêm cabeçalho e células alinhados em todas as linhas, inclusive estado vazio.
- Export buttons (`EXPORT_FINANCIAL_REPORTS`) escondidos na UI não bastam sozinhos — os endpoints por trás (`api.campaign.*Export.ts`) precisam recusar a chamada mesmo com URL direta (já resolvido fora deste plano, mas a Task de verificação final confere isso).
- `resolveProjectPermissions` precisa estar exportado de `requireProjectPermission.ts` antes de qualquer Task que o consome.

---

### Task 1: Exportar `resolveProjectPermissions`

**Files:**
- Modify: `src/infra/services/requireProjectPermission.ts`

**Interfaces:**
- Produces: `resolveProjectPermissions(adaptedRoute, user): Promise<{ campaign, projectPermissions: string[] }>` agora exportado — consumido pelas Tasks 5, 8 e 11.

- [ ] **Step 1: Editar o arquivo**

De:
```ts
export { requireProjectPermission, requireProjectPermissionApi };
```

Para:
```ts
export { requireProjectPermission, requireProjectPermissionApi, resolveProjectPermissions };
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

---

### Task 2: Autenticação em `route.campaign.ambassadorsReport.tsx`

**Files:**
- Modify: `src/main/routes/route.campaign.ambassadorsReport.tsx`

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
import type { Route } from "+/route.campaign.ambassadorsReport";
import { AmbassadorsReportPage } from "~/client/pages/ambassadorsReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { getAmbassadorsDashboard } from "../factories/ambassadorsDashboard/getAmbassadorsDashboardFactory";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { listAmbassadorRegions } from "../factories/ambassadorRegion/listAmbassadorRegionsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const campaign = await getCampaign.handle(adaptedRoute);
```

Para:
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
```

- [ ] **Step 2: Verificar**

Run: `npm run dev` e abrir `/campaign/:id/ambassadors-report` logado — continua funcionando. `npm run typecheck` sem erros.

---

### Task 3: Ocultar elementos financeiros em `ambassadorsReport/index.tsx`

**Files:**
- Modify: `src/client/pages/ambassadorsReport/index.tsx`

**Interfaces:**
- Consumes: `Can` de `~/client/components/can`, `useCampaignLayout` de `~/client/hooks/useCampaignLayout` (seguro aqui — página só é renderizada dentro do layout de campanha, sem contraparte fora dele).

- [ ] **Step 1: Imports e booleans**

Adicionar, junto aos imports de `~/client`:
```tsx
import { Can } from "~/client/components/can";
import { useCampaignLayout } from "~/client/hooks/useCampaignLayout";
```

Logo após a desestruturação do `useLoaderData`, adicionar:
```tsx
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");
```

- [ ] **Step 2: Botão "Exportar CSV"**

De:
```tsx
        <Button asChild variant="outline" className="gap-2">
          <a
            href={`/campaign/${campaignId}/api/ambassadors-export${location.search}`}
            download
          >
            <FileText size={16} />
            Exportar CSV
          </a>
        </Button>
```

Para:
```tsx
        <Can permission="EXPORT_FINANCIAL_REPORTS">
          <Button asChild variant="outline" className="gap-2">
            <a
              href={`/campaign/${campaignId}/api/ambassadors-export${location.search}`}
              download
            >
              <FileText size={16} />
              Exportar CSV
            </a>
          </Button>
        </Can>
```

- [ ] **Step 3: Card "Total em recorrências"**

De:
```tsx
        <Card.Root className="gap-3 p-6">
          <Card.MetricHeader label="Total em recorrências" icon={Repeat2} color="info" />
          <Card.MetricValue>{fmt(summary.totalRecurringAmount)}</Card.MetricValue>
          <span className="text-xs text-muted-foreground">
            Valor recorrente ativo gerado por indicações
          </span>
        </Card.Root>
      </div>
```

Para:
```tsx
        <Can permission="VIEW_FINANCIAL_REPORTS">
          <Card.Root className="gap-3 p-6">
            <Card.MetricHeader label="Total em recorrências" icon={Repeat2} color="info" />
            <Card.MetricValue>{fmt(summary.totalRecurringAmount)}</Card.MetricValue>
            <span className="text-xs text-muted-foreground">
              Valor recorrente ativo gerado por indicações
            </span>
          </Card.Root>
        </Can>
      </div>
```

- [ ] **Step 4: Gráfico de evolução — remover só a série de valor e o eixo direito**

De:
```tsx
  const evolutionData = {
    labels: chartLabels,
    datasets: [
      {
        type: "bar" as const,
        label: "Indicações",
        data: chartIndications,
        backgroundColor: "#2563eb",
        borderRadius: 3,
        yAxisID: "y",
      },
      {
        type: "line" as const,
        label: "Valor (R$)",
        data: chartAmounts,
        borderColor: "#16a34a",
        backgroundColor: "transparent",
        fill: false,
        tension: 0.4,
        pointRadius: 3,
        pointBackgroundColor: "#16a34a",
        yAxisID: "y1",
      },
    ],
  };
```

Para:
```tsx
  const evolutionData = {
    labels: chartLabels,
    datasets: [
      {
        type: "bar" as const,
        label: "Indicações",
        data: chartIndications,
        backgroundColor: "#2563eb",
        borderRadius: 3,
        yAxisID: "y",
      },
      ...(canViewFinancial
        ? [
            {
              type: "line" as const,
              label: "Valor (R$)",
              data: chartAmounts,
              borderColor: "#16a34a",
              backgroundColor: "transparent",
              fill: false,
              tension: 0.4,
              pointRadius: 3,
              pointBackgroundColor: "#16a34a",
              yAxisID: "y1",
            },
          ]
        : []),
    ],
  };
```

De:
```tsx
      y: {
        position: "left" as const,
        min: 0,
        max: yMax || 4,
        grid: { color: "rgba(0,0,0,0.05)" },
        ticks: { font: { size: 11 }, stepSize: Math.max(1, Math.floor(yMax / 4)) },
      },
      y1: {
        position: "right" as const,
        min: 0,
        max: y1Max || 500,
        grid: { drawOnChartArea: false },
        ticks: {
          font: { size: 11 },
          callback: (v: number | string) => {
            const val = Number(v);
            if (val === 0) return "R$ 0k";
            return `R$ ${(val / 1000).toFixed(0)}k`;
          },
        },
      },
    },
  };
```

Para:
```tsx
      y: {
        position: "left" as const,
        min: 0,
        max: yMax || 4,
        grid: { color: "rgba(0,0,0,0.05)" },
        ticks: { font: { size: 11 }, stepSize: Math.max(1, Math.floor(yMax / 4)) },
      },
      ...(canViewFinancial
        ? {
            y1: {
              position: "right" as const,
              min: 0,
              max: y1Max || 500,
              grid: { drawOnChartArea: false },
              ticks: {
                font: { size: 11 },
                callback: (v: number | string) => {
                  const val = Number(v);
                  if (val === 0) return "R$ 0k";
                  return `R$ ${(val / 1000).toFixed(0)}k`;
                },
              },
            },
          }
        : {}),
    },
  };
```

- [ ] **Step 5: Card "Faixas de valores das doações"**

De:
```tsx
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card.Root className="gap-4 p-6">
          <p className="text-sm font-semibold text-(--text-heading)">Faixas de valores das doações</p>
          <div className="h-64">
            <Bar data={donationBracketsData} options={bracketsOptions} />
          </div>
        </Card.Root>

        <Card.Root className="gap-6 p-6">
```

Para:
```tsx
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Can permission="VIEW_FINANCIAL_REPORTS">
          <Card.Root className="gap-4 p-6">
            <p className="text-sm font-semibold text-(--text-heading)">Faixas de valores das doações</p>
            <div className="h-64">
              <Bar data={donationBracketsData} options={bracketsOptions} />
            </div>
          </Card.Root>
        </Can>

        <Card.Root className="gap-6 p-6">
```

- [ ] **Step 6: Card "Formas de pagamento" — ocultar só o valor em R$**

De:
```tsx
                  <span className="flex-1 text-sm text-(--text-heading)">{m.label}</span>
                  <span className="text-sm font-semibold text-(--text-heading)">
                    {fmt(m.totalAmount)}
                  </span>
                  <span className="text-sm text-muted-foreground">({m.percentage}%)</span>
```

Para:
```tsx
                  <span className="flex-1 text-sm text-(--text-heading)">{m.label}</span>
                  {canViewFinancial && (
                    <span className="text-sm font-semibold text-(--text-heading)">
                      {fmt(m.totalAmount)}
                    </span>
                  )}
                  <span className="text-sm text-muted-foreground">({m.percentage}%)</span>
```

- [ ] **Step 7: Coluna "Recorrências (R$)"**

De:
```tsx
                <Table.Head className="text-right">Indicações acumuladas</Table.Head>
                <Table.Head className="text-right">Recorrências (R$)</Table.Head>
              </Table.Row>
```

Para:
```tsx
                <Table.Head className="text-right">Indicações acumuladas</Table.Head>
                {canViewFinancial && (
                  <Table.Head className="text-right">Recorrências (R$)</Table.Head>
                )}
              </Table.Row>
```

De:
```tsx
                    <Table.Cell className="text-right text-muted-foreground">
                      {a.totalIndications}
                    </Table.Cell>
                    <Table.Cell className="text-right font-medium">
                      {a.totalRecurringAmount}
                    </Table.Cell>
                  </Table.Row>
```

Para:
```tsx
                    <Table.Cell className="text-right text-muted-foreground">
                      {a.totalIndications}
                    </Table.Cell>
                    {canViewFinancial && (
                      <Table.Cell className="text-right font-medium">
                        {a.totalRecurringAmount}
                      </Table.Cell>
                    )}
                  </Table.Row>
```

- [ ] **Step 8: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/ambassadors-report` — tudo normal.
2. Em `src/infra/gateways/campaign.ts:277-281`, trocar o array retornado para `PROJECT_ALL_PERMISSIONS.filter((p) => !["VIEW_FINANCIAL_REPORTS", "EXPORT_FINANCIAL_REPORTS"].includes(p))`, recarregar — confirmar: card "Total em recorrências" sumiu, série "Valor (R$)" e eixo direito do gráfico sumiram, card "Faixas de valores" sumiu, valor em R$ no card "Formas de pagamento" sumiu (nome/% continuam), coluna "Recorrências (R$)" sumiu, botão "Exportar CSV" sumiu.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 4: Autenticação + `canViewFinancial` em `route.campaign.defaultersReport.tsx`

**Files:**
- Modify: `src/main/routes/route.campaign.defaultersReport.tsx`

**Interfaces:**
- Consumes: `resolveProjectPermissions` (Task 1).
- Produces: loader retorna também `canViewFinancial: boolean`.

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
import type { Route } from "+/route.campaign.defaultersReport";
import { DefaultersReportPage } from "~/client/pages/defaultersReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getDefaultingDonors } from "../factories/defaultingDonors/getDefaultingDonorsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const campaign = await getCampaign.handle(adaptedRoute);
  const accountUuid = String(campaign.apiDonationPublicId ?? campaign.id);
  const months = Number(adaptedRoute.query.months ?? 4);

  const defaultingDonors = await getDefaultingDonors.handle(
    accountUuid,
    months,
  );

  return { defaultingDonors, months };
}
```

Para:
```tsx
import type { Route } from "+/route.campaign.defaultersReport";
import { redirect } from "react-router";
import { DefaultersReportPage } from "~/client/pages/defaultersReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getDefaultingDonors } from "../factories/defaultingDonors/getDefaultingDonorsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const campaign = await getCampaign.handle(adaptedRoute);
  const accountUuid = String(campaign.apiDonationPublicId ?? campaign.id);
  const months = Number(adaptedRoute.query.months ?? 4);

  const [defaultingDonors, { projectPermissions }] = await Promise.all([
    getDefaultingDonors.handle(accountUuid, months),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  return {
    defaultingDonors,
    months,
    canViewFinancial: projectPermissions.includes("VIEW_FINANCIAL_REPORTS"),
  };
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

---

### Task 5: `canViewFinancial` fixo em `route.defaultersReport.tsx` (visão geral) + tipo compartilhado

**Files:**
- Modify: `src/main/routes/route.defaultersReport.tsx`
- Modify: `src/client/types/defaultersReportLoader.ts`

- [ ] **Step 1: Editar `route.defaultersReport.tsx`**

De:
```tsx
  return { defaultingDonors, months, campaigns };
```

Para:
```tsx
  return { defaultingDonors, months, campaigns, canViewFinancial: true };
```

- [ ] **Step 2: Editar o tipo compartilhado**

De:
```ts
type DefaultersReportLoader = {
  defaultingDonors: DefaultingDonorsJson;
  months: number;
  campaigns?: { id: string; name: string }[];
};
```

Para:
```ts
type DefaultersReportLoader = {
  defaultingDonors: DefaultingDonorsJson;
  months: number;
  campaigns?: { id: string; name: string }[];
  canViewFinancial: boolean;
};
```

(Ajustar os nomes exatos dos campos ao que já existe no arquivo real — ler antes de editar; o conteúdo acima é o que foi confirmado na investigação desta sessão.)

- [ ] **Step 3: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

---

### Task 6: Ocultar elementos financeiros em `defaultersReport/index.tsx`

**Files:**
- Modify: `src/client/pages/defaultersReport/index.tsx`

**Interfaces:**
- Consumes: `canViewFinancial` do `useLoaderData<DefaultersReportLoader>()` (Tasks 4-5) — **não usar `useCampaignLayout()`**, componente compartilhado com a rota sem campanha.

- [ ] **Step 1: Ler o boolean do loader**

De:
```tsx
  const { defaultingDonors, months: currentMonths, campaigns } =
    useLoaderData<DefaultersReportLoader>();
```

Para:
```tsx
  const { defaultingDonors, months: currentMonths, campaigns, canViewFinancial } =
    useLoaderData<DefaultersReportLoader>();
```

- [ ] **Step 2: Botão "Exportar XLS" do topo**

De:
```tsx
        {exportHref && (
          <Button variant="outline" asChild>
            <a href={exportHref}>
              <Download size={16} />
              Exportar XLS
            </a>
          </Button>
        )}
```

Para:
```tsx
        {exportHref && canViewFinancial && (
          <Button variant="outline" asChild>
            <a href={exportHref}>
              <Download size={16} />
              Exportar XLS
            </a>
          </Button>
        )}
```

- [ ] **Step 3: Cards "Total médio por mês" e "Total médio por doador"**

De:
```tsx
        <Card.Root className="p-6">
          <div className="flex items-center gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--spotlight-warning),0.24)] text-[rgb(var(--spotlight-warning))]">
              <CalendarDays size={24} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">
                Total médio por mês
              </p>
              <p className="text-xl font-semibold tracking-tight text-(--text-heading)">
                {defaultingDonors.averageMonthlyAmount}
              </p>
              <p className="text-xs text-muted-foreground">
                Média mensal do valor pendente ({currentMonths} meses)
              </p>
            </div>
          </div>
        </Card.Root>

        <Card.Root className="p-6">
          <div className="flex items-center gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-(--badge-violet-bg) text-(--badge-violet-text)">
              <CircleDollarSign size={24} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">
                Total médio por doador
              </p>
              <p className="text-xl font-semibold tracking-tight text-(--text-heading)">
                {defaultingDonors.averageAmountPerDonor}
              </p>
              <p className="text-xs text-muted-foreground">
                Total pendente: {defaultingDonors.totalPendingAmount}
              </p>
            </div>
          </div>
        </Card.Root>
      </div>
```

Para:
```tsx
        {canViewFinancial && (
          <>
            <Card.Root className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--spotlight-warning),0.24)] text-[rgb(var(--spotlight-warning))]">
                  <CalendarDays size={24} />
                </div>
                <div className="flex flex-col gap-1">
                  <p className="text-sm text-muted-foreground">
                    Total médio por mês
                  </p>
                  <p className="text-xl font-semibold tracking-tight text-(--text-heading)">
                    {defaultingDonors.averageMonthlyAmount}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Média mensal do valor pendente ({currentMonths} meses)
                  </p>
                </div>
              </div>
            </Card.Root>

            <Card.Root className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-(--badge-violet-bg) text-(--badge-violet-text)">
                  <CircleDollarSign size={24} />
                </div>
                <div className="flex flex-col gap-1">
                  <p className="text-sm text-muted-foreground">
                    Total médio por doador
                  </p>
                  <p className="text-xl font-semibold tracking-tight text-(--text-heading)">
                    {defaultingDonors.averageAmountPerDonor}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Total pendente: {defaultingDonors.totalPendingAmount}
                  </p>
                </div>
              </div>
            </Card.Root>
          </>
        )}
      </div>
```

- [ ] **Step 4: Coluna "Valor pendente"**

De:
```tsx
                <Table.Head className="text-right">Valor pendente</Table.Head>
                <Table.Head>Cadastro</Table.Head>
```

Para:
```tsx
                {canViewFinancial && (
                  <Table.Head className="text-right">Valor pendente</Table.Head>
                )}
                <Table.Head>Cadastro</Table.Head>
```

De:
```tsx
                      <Table.Cell className="text-right font-semibold">
                        {defaulter.pendingAmount}
                      </Table.Cell>
                      <Table.Cell className="text-muted-foreground">
                        {defaulter.createdAt}
                      </Table.Cell>
```

Para:
```tsx
                      {canViewFinancial && (
                        <Table.Cell className="text-right font-semibold">
                          {defaulter.pendingAmount}
                        </Table.Cell>
                      )}
                      <Table.Cell className="text-muted-foreground">
                        {defaulter.createdAt}
                      </Table.Cell>
```

- [ ] **Step 5: Coluna "Doações na campanha" — manter contagem, ocultar valor**

De:
```tsx
                      <Table.Cell className="text-right">
                        <span className="font-semibold">
                          {defaulter.totalPaidAmount}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {defaulter.totalPaidDonationsCount}
                        </span>
                      </Table.Cell>
```

Para:
```tsx
                      <Table.Cell className="text-right">
                        {canViewFinancial && (
                          <span className="font-semibold">
                            {defaulter.totalPaidAmount}
                            {" "}
                            ·{" "}
                          </span>
                        )}
                        <span className="text-muted-foreground">
                          {defaulter.totalPaidDonationsCount}
                        </span>
                      </Table.Cell>
```

- [ ] **Step 6: Botão "Exportar XLS" perto da tabela**

De:
```tsx
              {exportHref && (
                <Button variant="outline" size="sm" asChild>
                  <a href={exportHref}>
                    <Download size={14} />
                    Exportar XLS
                  </a>
                </Button>
              )}
```

Para:
```tsx
              {exportHref && canViewFinancial && (
                <Button variant="outline" size="sm" asChild>
                  <a href={exportHref}>
                    <Download size={14} />
                    Exportar XLS
                  </a>
                </Button>
              )}
```

- [ ] **Step 7: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/defaulters-report` — tudo igual a antes.
2. Em `src/infra/gateways/campaign.ts:277-281`, remover `"VIEW_FINANCIAL_REPORTS"` do array, recarregar — confirmar: os dois cards financeiros sumiram ("Total de inadimplentes" continua, se existir), coluna "Valor pendente" sumiu, coluna "Doações na campanha" mostra só a contagem (sem "·" solto), os dois botões "Exportar XLS" sumiram.
3. Abrir a rota geral `/defaulters-report` (fora de campanha) — confirmar que nada mudou lá (sempre mostra valores).
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 7: `canViewFinancial`/`canExportFinancial` em `route.campaign.donations.tsx`

**Files:**
- Modify: `src/main/routes/route.campaign.donations.tsx`

**Interfaces:**
- Consumes: `AuthService` (já usado), `resolveProjectPermissions` (Task 1).
- Produces: loader retorna também `canViewFinancial: boolean` e `canExportFinancial: boolean`, consumidos pelas Tasks 9-11. `DonationsLoader` (tipo derivado automaticamente via `Awaited<ReturnType<typeof loader>>` em `src/client/types/paymentStatementsLoader.ts`) passa a incluir os dois campos sem edição manual do arquivo de tipo.

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
import type { Route } from "+/route.campaign.donations";
import { redirect } from "react-router";
import { DonationsPage } from "~/client/pages/paymentStatements";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { getPaymentMetrics, listPayments } from "../factories/paymentMetrics/getPaymentMetricsFactory";
import { listDonorsByCampaign } from "../factories/donor/listDonorsByCampaignFactory";
import { getDonationsSummary } from "../factories/donationsSummary/getDonationsSummaryFactory";
import { paymentFactory } from "../factories/payment/paymentFactory";
import { paymentMethodFactory } from "../factories/paymentMethod/paymentMethodFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const [metrics, payments, donors, summary, { paymentMethods }] = await Promise.all([
    getPaymentMetrics.handle(adaptedRoute),
    listPayments.handle(adaptedRoute),
    listDonorsByCampaign.handle(adaptedRoute),
    getDonationsSummary.handle(adaptedRoute),
    paymentMethodFactory.handleLoader(adaptedRoute),
  ]);

  return { metrics, payments, donors, summary, paymentMethods, campaigns: [] as Array<{ id: string; name: string }> };
}
```

Para:
```tsx
import type { Route } from "+/route.campaign.donations";
import { redirect } from "react-router";
import { DonationsPage } from "~/client/pages/paymentStatements";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getPaymentMetrics, listPayments } from "../factories/paymentMetrics/getPaymentMetricsFactory";
import { listDonorsByCampaign } from "../factories/donor/listDonorsByCampaignFactory";
import { getDonationsSummary } from "../factories/donationsSummary/getDonationsSummaryFactory";
import { paymentFactory } from "../factories/payment/paymentFactory";
import { paymentMethodFactory } from "../factories/paymentMethod/paymentMethodFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const [metrics, payments, donors, summary, { paymentMethods }, { projectPermissions }] = await Promise.all([
    getPaymentMetrics.handle(adaptedRoute),
    listPayments.handle(adaptedRoute),
    listDonorsByCampaign.handle(adaptedRoute),
    getDonationsSummary.handle(adaptedRoute),
    paymentMethodFactory.handleLoader(adaptedRoute),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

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
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

---

### Task 8: `canViewFinancial`/`canExportFinancial` fixos em `route.donations.tsx` (visão geral)

**Files:**
- Modify: `src/main/routes/route.donations.tsx`

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
  return { ...allDonationsMock, metrics, payments, campaigns, donors };
```

Para:
```tsx
  return { ...allDonationsMock, metrics, payments, campaigns, donors, canViewFinancial: true, canExportFinancial: true };
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

---

### Task 9: Ocultar cards financeiros + botão de export em `paymentStatements/index.tsx`

**Files:**
- Modify: `src/client/pages/paymentStatements/index.tsx`

**Interfaces:**
- Consumes: `canViewFinancial`, `canExportFinancial` do `useLoaderData<DonationsLoader>()` (Tasks 7-8) — **não usar `useCampaignLayout()`**, componente compartilhado com a rota geral `/donations`.
- Consumes: `MetricCard` com suporte a `breakdown: []` sem separador órfão (Task 12, pré-requisito — fazer a Task 12 antes desta).

- [ ] **Step 1: Ler os booleans do loader**

De:
```tsx
  const { metrics, summary } = useLoaderData<DonationsLoader>();
```

Para:
```tsx
  const { metrics, summary, canViewFinancial, canExportFinancial } = useLoaderData<DonationsLoader>();
```

- [ ] **Step 2: Filtrar `metricCards`**

De:
```tsx
  const metricCards: MetricCardProps[] = [
    {
      label: "Total recebido",
      value: metrics.released,
      subtitle: "doações confirmadas",
      icon: DollarSign,
      iconBg: "bg-[rgba(var(--spotlight-success),0.1)]",
      iconColor: "text-[rgb(var(--spotlight-success))]",
      breakdown: [
        { icon: Globe, label: "Online", value: metrics.receivedOnline },
        { icon: Banknote, label: "Offline", value: metrics.receivedOffline },
      ],
    },
    {
      label: "Ticket médio",
      value: summary.averageTicketPeriod,
      subtitle: summary.variationPercentage
        ? `${summary.variationPercentage} vs. mês anterior`
        : "vs. mês anterior",
      icon: TrendingUp,
      iconBg: "bg-[rgba(var(--spotlight-info),0.1)]",
      iconColor: "text-[rgb(var(--spotlight-info))]",
      breakdown: [
        { icon: Zap, label: "Doações únicas", value: summary.oneTimeDonationsAmount },
        { icon: RefreshCw, label: "Recorrentes", value: summary.recurringDonationsAmount },
      ],
    },
    {
      label: "Doadores",
      value: summary.subscriptionsActiveCount,
      subtitle: "assinaturas ativas",
      icon: Users,
      iconBg: "bg-[rgba(var(--spotlight-primary),0.1)]",
      iconColor: "text-[rgb(var(--spotlight-primary))]",
      breakdown: [
        { icon: UserCheck, label: "Assinaturas ativas", value: summary.subscriptionsActiveAmount },
        { icon: UserPlus, label: "Novas no período", value: summary.subscriptionsCreatedInPeriodActiveAmount },
      ],
    },
    {
      label: "Pendências",
      value: metrics.pending,
      subtitle: "exigem atenção",
      icon: AlertTriangle,
      iconBg: "bg-[rgba(var(--spotlight-warning),0.1)]",
      iconColor: "text-[rgb(var(--spotlight-warning))]",
      breakdown: [
        {
          icon: Hourglass,
          label: "Aguardando pgto",
          value: metrics.awaitingRelease,
        },
        { icon: TriangleAlert, label: "Em atraso", value: metrics.overdue },
        { icon: XCircle, label: "Cancelados", value: metrics.canceled },
      ],
    },
  ];
```

Para:
```tsx
  const metricCards: MetricCardProps[] = [
    ...(canViewFinancial
      ? [
          {
            label: "Total recebido",
            value: metrics.released,
            subtitle: "doações confirmadas",
            icon: DollarSign,
            iconBg: "bg-[rgba(var(--spotlight-success),0.1)]",
            iconColor: "text-[rgb(var(--spotlight-success))]",
            breakdown: [
              { icon: Globe, label: "Online", value: metrics.receivedOnline },
              { icon: Banknote, label: "Offline", value: metrics.receivedOffline },
            ],
          },
          {
            label: "Ticket médio",
            value: summary.averageTicketPeriod,
            subtitle: summary.variationPercentage
              ? `${summary.variationPercentage} vs. mês anterior`
              : "vs. mês anterior",
            icon: TrendingUp,
            iconBg: "bg-[rgba(var(--spotlight-info),0.1)]",
            iconColor: "text-[rgb(var(--spotlight-info))]",
            breakdown: [
              { icon: Zap, label: "Doações únicas", value: summary.oneTimeDonationsAmount },
              { icon: RefreshCw, label: "Recorrentes", value: summary.recurringDonationsAmount },
            ],
          },
        ]
      : []),
    {
      label: "Doadores",
      value: summary.subscriptionsActiveCount,
      subtitle: "assinaturas ativas",
      icon: Users,
      iconBg: "bg-[rgba(var(--spotlight-primary),0.1)]",
      iconColor: "text-[rgb(var(--spotlight-primary))]",
      breakdown: canViewFinancial
        ? [
            { icon: UserCheck, label: "Assinaturas ativas", value: summary.subscriptionsActiveAmount },
            { icon: UserPlus, label: "Novas no período", value: summary.subscriptionsCreatedInPeriodActiveAmount },
          ]
        : [],
    },
    ...(canViewFinancial
      ? [
          {
            label: "Pendências",
            value: metrics.pending,
            subtitle: "exigem atenção",
            icon: AlertTriangle,
            iconBg: "bg-[rgba(var(--spotlight-warning),0.1)]",
            iconColor: "text-[rgb(var(--spotlight-warning))]",
            breakdown: [
              {
                icon: Hourglass,
                label: "Aguardando pgto",
                value: metrics.awaitingRelease,
              },
              { icon: TriangleAlert, label: "Em atraso", value: metrics.overdue },
              { icon: XCircle, label: "Cancelados", value: metrics.canceled },
            ],
          },
        ]
      : []),
  ];
```

- [ ] **Step 3: Botão "Exportar"**

De:
```tsx
          <Button variant="outline" className="text-foreground" onClick={downloadReport}>
            <Download size={16} />
            Exportar
          </Button>
```

Para:
```tsx
          {canExportFinancial && (
            <Button variant="outline" className="text-foreground" onClick={downloadReport}>
              <Download size={16} />
              Exportar
            </Button>
          )}
```

- [ ] **Step 4: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donations` — os 4 cards e o botão "Exportar" aparecem normalmente.
2. Em `src/infra/gateways/campaign.ts:277-281`, trocar para `PROJECT_ALL_PERMISSIONS.filter((p) => !["VIEW_FINANCIAL_REPORTS", "EXPORT_FINANCIAL_REPORTS"].includes(p))`, recarregar — confirmar: só o card "Doadores" aparece (sem breakdown, sem separador órfão), botão "Exportar" sumiu.
3. Abrir a rota geral `/donations` (fora de campanha) — confirmar que nada mudou lá.
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 10: Ocultar coluna "Valor" na tabela de pagamentos

**Files:**
- Modify: `src/client/pages/paymentStatements/components/paymentsTable/index.tsx:186`

**Interfaces:**
- Consumes: `canViewFinancial` do `useLoaderData<DonationsLoader>()`, já importado neste arquivo — **não adicionar `useCampaignLayout`**.

- [ ] **Step 1: Ler o boolean do loader**

De:
```tsx
  const { payments, donors, campaigns } = useLoaderData<DonationsLoader>();
```

Para:
```tsx
  const { payments, donors, campaigns, canViewFinancial } = useLoaderData<DonationsLoader>();
```

- [ ] **Step 2: Remover a coluna "Valor" condicionalmente**

De:
```tsx
              <Table.Head>Doador</Table.Head>
              {!campaignId && <Table.Head>Campanha</Table.Head>}
              <Table.Head>Tipo</Table.Head>
              <Table.Head>Valor</Table.Head>
              <Table.Head>Status</Table.Head>
```

Para:
```tsx
              <Table.Head>Doador</Table.Head>
              {!campaignId && <Table.Head>Campanha</Table.Head>}
              <Table.Head>Tipo</Table.Head>
              {canViewFinancial && <Table.Head>Valor</Table.Head>}
              <Table.Head>Status</Table.Head>
```

De:
```tsx
                <Table.Cell className="text-secondary-foreground font-semibold">
                  {payment.amount}
                </Table.Cell>
                <Table.Cell>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={STATUS_BADGE[payment.status] ?? "neutral"}>
```

Para:
```tsx
                {canViewFinancial && (
                  <Table.Cell className="text-secondary-foreground font-semibold">
                    {payment.amount}
                  </Table.Cell>
                )}
                <Table.Cell>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={STATUS_BADGE[payment.status] ?? "neutral"}>
```

- [ ] **Step 3: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donations` — coluna "Valor" aparece normalmente.
2. Aplicar o bypass do Task 9, recarregar — confirmar que a coluna some do cabeçalho e de cada linha, sem desalinhar as demais colunas nem o estado vazio.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 11: Ocultar valor no modal de detalhe do pagamento

**Files:**
- Modify: `src/client/pages/paymentStatements/components/paymentDetailDialog.tsx`

**Interfaces:**
- Consumes: `canViewFinancial` do `useLoaderData<DonationsLoader>()` — este arquivo ainda não importa `useLoaderData`, precisa adicionar.

- [ ] **Step 1: Adicionar `useLoaderData` e ler o boolean**

De:
```tsx
import { useCallback, useEffect, useState } from "react";
import { useFetcher, useParams } from "react-router";
```

Para:
```tsx
import { useCallback, useEffect, useState } from "react";
import { useFetcher, useLoaderData, useParams } from "react-router";
```

No corpo de `PaymentDetailDialog`, no início da função (antes de qualquer outro hook), adicionar:
```tsx
  const { canViewFinancial } = useLoaderData<DonationsLoader>();
```

- [ ] **Step 2: Valor no cabeçalho do modal**

De:
```tsx
            <div className="flex shrink-0 items-center gap-2.5 sm:flex-col sm:items-end sm:gap-0">
              <div className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {payment?.amount}
              </div>
              {payment && (
```

Para:
```tsx
            <div className="flex shrink-0 items-center gap-2.5 sm:flex-col sm:items-end sm:gap-0">
              {canViewFinancial && (
                <div className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  {payment?.amount}
                </div>
              )}
              {payment && (
```

- [ ] **Step 3: Bloco "Valor" na seção "Detalhes"**

De:
```tsx
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Valor
                    </div>
                    <div className="text-base font-semibold text-foreground">
                      {payment.amount}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Vencimento
                    </div>
```

Para:
```tsx
                  {canViewFinancial && (
                    <div className="space-y-1">
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">
                        Valor
                      </div>
                      <div className="text-base font-semibold text-foreground">
                        {payment.amount}
                      </div>
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Vencimento
                    </div>
```

- [ ] **Step 4: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donations`, clicar em "Ver detalhes" de um pagamento — modal mostra o valor no cabeçalho e na seção "Detalhes".
2. Aplicar o bypass do Task 9, recarregar, reabrir o modal — confirmar que o valor some dos dois lugares, badge de status continua.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 12: Autenticação + `canViewFinancial` em `route.campaign.monthlyDonorsReport.tsx` e `route.monthlyDonorsReport.tsx`

**Files:**
- Modify: `src/main/routes/route.campaign.monthlyDonorsReport.tsx`
- Modify: `src/main/routes/route.monthlyDonorsReport.tsx`
- Modify: `src/client/types/monthlyDonorsReportLoader.ts`

**Interfaces:**
- Consumes: `resolveProjectPermissions` (Task 1).
- Produces: ambos os loaders retornam `canViewFinancial: boolean`, consumido pela Task 13.

- [ ] **Step 1: Editar `route.campaign.monthlyDonorsReport.tsx`**

De:
```tsx
import type { Route } from "+/route.campaign.monthlyDonorsReport";
import { MonthlyDonorsReportPage } from "~/client/pages/monthlyDonorsReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getMonthlyDonors } from "../factories/monthlyDonors/getMonthlyDonorsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const campaign = await getCampaign.handle(adaptedRoute);
  const projectId = String(campaign.apiDonationPublicId ?? campaign.id);

  const monthlyDonors = await getMonthlyDonors.handle(adaptedRoute, { projectId });

  return { monthlyDonors };
}
```

Para:
```tsx
import type { Route } from "+/route.campaign.monthlyDonorsReport";
import { redirect } from "react-router";
import { MonthlyDonorsReportPage } from "~/client/pages/monthlyDonorsReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getMonthlyDonors } from "../factories/monthlyDonors/getMonthlyDonorsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const campaign = await getCampaign.handle(adaptedRoute);
  const projectId = String(campaign.apiDonationPublicId ?? campaign.id);

  const [monthlyDonors, { projectPermissions }] = await Promise.all([
    getMonthlyDonors.handle(adaptedRoute, { projectId }),
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  return {
    monthlyDonors,
    canViewFinancial: projectPermissions.includes("VIEW_FINANCIAL_REPORTS"),
  };
}
```

- [ ] **Step 2: Editar `route.monthlyDonorsReport.tsx` (visão geral)**

De:
```tsx
  return { monthlyDonors, campaigns };
```

Para:
```tsx
  return { monthlyDonors, campaigns, canViewFinancial: true };
```

- [ ] **Step 3: Editar o tipo compartilhado**

Ler `src/client/types/monthlyDonorsReportLoader.ts` primeiro para confirmar o shape exato, depois adicionar `canViewFinancial: boolean` ao tipo (mesmo padrão da Task 5).

- [ ] **Step 4: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

---

### Task 13: Ocultar colunas financeiras em `monthlyDonorsReport/index.tsx`

**Files:**
- Modify: `src/client/pages/monthlyDonorsReport/index.tsx`

**Interfaces:**
- Consumes: `canViewFinancial` do `useLoaderData<MonthlyDonorsReportLoader>()` (Task 12) — **não usar `useCampaignLayout()`**, componente compartilhado com a rota geral.

- [ ] **Step 1: Ler o boolean do loader**

De:
```tsx
  const { monthlyDonors, campaigns } = useLoaderData<MonthlyDonorsReportLoader>();
```

Para:
```tsx
  const { monthlyDonors, campaigns, canViewFinancial } = useLoaderData<MonthlyDonorsReportLoader>();
```

- [ ] **Step 2: Remover colunas de mês + "Total" do cabeçalho**

De:
```tsx
              <Table.Row>
                <Table.Head>Doador</Table.Head>
                {isGeneralView && <Table.Head>Campanha</Table.Head>}
                {monthlyDonors.months.map((month) => (
                  <Table.Head key={month} className="text-right">
                    {formatMonthLabel(month)}
                  </Table.Head>
                ))}
                <Table.Head className="text-right">Total</Table.Head>
              </Table.Row>
```

Para:
```tsx
              <Table.Row>
                <Table.Head>Doador</Table.Head>
                {isGeneralView && <Table.Head>Campanha</Table.Head>}
                {canViewFinancial && (
                  <>
                    {monthlyDonors.months.map((month) => (
                      <Table.Head key={month} className="text-right">
                        {formatMonthLabel(month)}
                      </Table.Head>
                    ))}
                    <Table.Head className="text-right">Total</Table.Head>
                  </>
                )}
              </Table.Row>
```

- [ ] **Step 3: Remover as mesmas colunas do corpo da tabela**

De:
```tsx
                      {isGeneralView && (
                        <Table.Cell className="text-muted-foreground">
                          {donor.campaignName}
                        </Table.Cell>
                      )}
                      {monthlyDonors.months.map((month) => (
                        <Table.Cell key={month} className="text-right">
                          {donor.monthlyAmounts[month] ?? "-"}
                        </Table.Cell>
                      ))}
                      <Table.Cell className="text-right font-semibold">
                        {donor.totalAmount}
                      </Table.Cell>
                    </Table.Row>
```

Para:
```tsx
                      {isGeneralView && (
                        <Table.Cell className="text-muted-foreground">
                          {donor.campaignName}
                        </Table.Cell>
                      )}
                      {canViewFinancial && (
                        <>
                          {monthlyDonors.months.map((month) => (
                            <Table.Cell key={month} className="text-right">
                              {donor.monthlyAmounts[month] ?? "-"}
                            </Table.Cell>
                          ))}
                          <Table.Cell className="text-right font-semibold">
                            {donor.totalAmount}
                          </Table.Cell>
                        </>
                      )}
                    </Table.Row>
```

- [ ] **Step 4: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/monthly-donors-report` — colunas de mês e "Total" aparecem normalmente.
2. Aplicar o bypass (remover `"VIEW_FINANCIAL_REPORTS"`), recarregar — confirmar que só "Doador" (e "Campanha" se aplicável) restam, sem células órfãs.
3. Abrir a rota geral `/monthly-donors-report` (fora de campanha) — confirmar que nada mudou lá.
4. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 14: Autenticação em `route.campaign.donorsWithoutDonationReport.tsx`

**Files:**
- Modify: `src/main/routes/route.campaign.donorsWithoutDonationReport.tsx`

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
import type { Route } from "+/route.campaign.donorsWithoutDonationReport";
import { DonorsWithoutDonationReportPage } from "~/client/pages/donorsWithoutDonationReport";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getRegistrationsWithoutDonations } from "../factories/registrationsWithoutDonations/getRegistrationsWithoutDonationsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const campaign = await getCampaign.handle(adaptedRoute);
```

Para:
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
```

- [ ] **Step 2: Verificar**

Run: `npm run typecheck` — sem erros. `npm run dev`, abrir `/campaign/:id/donors-without-donation-report` logado — continua funcionando.

---

### Task 15: Ocultar elementos financeiros em `donorsWithoutDonationReport/index.tsx`

**Files:**
- Modify: `src/client/pages/donorsWithoutDonationReport/index.tsx`

**Interfaces:**
- Consumes: `Can` de `~/client/components/can`, `useCampaignLayout` de `~/client/hooks/useCampaignLayout` (seguro — sem contraparte fora de campanha).

- [ ] **Step 1: Imports e boolean**

Adicionar:
```tsx
import { Can } from "~/client/components/can";
import { useCampaignLayout } from "~/client/hooks/useCampaignLayout";
```

Logo após a desestruturação do loader, adicionar:
```tsx
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");
```

- [ ] **Step 2: Card "Potencial mensal"**

De:
```tsx
        <Card.Root className="p-6">
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--spotlight-success),0.18)] text-[rgb(var(--spotlight-success))]">
              <CircleDollarSign size={24} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">
                Potencial mensal
              </p>
              <p className="text-xl font-semibold tracking-tight text-(--text-heading)">
                {summary.monthlyPotentialAmount}
              </p>
              <p className="text-xs text-muted-foreground">
                Valores recorrentes escolhidos
              </p>
            </div>
          </div>
        </Card.Root>
      </div>
```

Para:
```tsx
        <Can permission="VIEW_FINANCIAL_REPORTS">
          <Card.Root className="p-6">
            <div className="flex items-start gap-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--spotlight-success),0.18)] text-[rgb(var(--spotlight-success))]">
                <CircleDollarSign size={24} />
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-sm text-muted-foreground">
                  Potencial mensal
                </p>
                <p className="text-xl font-semibold tracking-tight text-(--text-heading)">
                  {summary.monthlyPotentialAmount}
                </p>
                <p className="text-xs text-muted-foreground">
                  Valores recorrentes escolhidos
                </p>
              </div>
            </div>
          </Card.Root>
        </Can>
      </div>
```

- [ ] **Step 3: Coluna "Valor escolhido"**

De:
```tsx
              <Table.Row>
                <Table.Head>Nome</Table.Head>
                <Table.Head>CPF/CNPJ</Table.Head>
                <Table.Head>Telefone</Table.Head>
                <Table.Head>E-mail</Table.Head>
                <Table.Head className="text-right">
                  Valor escolhido
                </Table.Head>
                <Table.Head>Forma de pagamento</Table.Head>
                <Table.Head>Tipo</Table.Head>
                <Table.Head>Data de cadastro</Table.Head>
              </Table.Row>
```

Para:
```tsx
              <Table.Row>
                <Table.Head>Nome</Table.Head>
                <Table.Head>CPF/CNPJ</Table.Head>
                <Table.Head>Telefone</Table.Head>
                <Table.Head>E-mail</Table.Head>
                {canViewFinancial && (
                  <Table.Head className="text-right">
                    Valor escolhido
                  </Table.Head>
                )}
                <Table.Head>Forma de pagamento</Table.Head>
                <Table.Head>Tipo</Table.Head>
                <Table.Head>Data de cadastro</Table.Head>
              </Table.Row>
```

De:
```tsx
                    <Table.Cell className="text-muted-foreground">
                      {registration.email}
                    </Table.Cell>
                    <Table.Cell className="text-right font-semibold">
                      {registration.chosenAmount}
                    </Table.Cell>
                    <Table.Cell>
                      <Badge
                        variant={
                          PAYMENT_METHOD_BADGE[registration.paymentMethod] ??
                          "neutral"
                        }
                      >
```

Para:
```tsx
                    <Table.Cell className="text-muted-foreground">
                      {registration.email}
                    </Table.Cell>
                    {canViewFinancial && (
                      <Table.Cell className="text-right font-semibold">
                        {registration.chosenAmount}
                      </Table.Cell>
                    )}
                    <Table.Cell>
                      <Badge
                        variant={
                          PAYMENT_METHOD_BADGE[registration.paymentMethod] ??
                          "neutral"
                        }
                      >
```

- [ ] **Step 4: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donors-without-donation-report` — card e coluna aparecem normalmente.
2. Remover `"VIEW_FINANCIAL_REPORTS"` do array em `src/infra/gateways/campaign.ts:277-281`, recarregar — confirmar que o card "Potencial mensal" some (3 cards restantes, grid sem quebrar) e a coluna "Valor escolhido" some do cabeçalho e de cada linha.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 16: Ocultar cards financeiros do resumo de doadores (Recorrências)

**Files:**
- Modify: `src/client/pages/donors/components/summaryCards.tsx`

**Interfaces:**
- Consumes: `Can` de `~/client/components/can` (seguro — `route.campaign.donors.tsx` não tem contraparte fora de campanha).

- [ ] **Step 1: Editar o arquivo**

Adicionar o import:
```tsx
import { Can } from "~/client/components/can";
```

De:
```tsx
      <SummaryCard
        label="Total recorrente"
        value={formatCurrency(String(summary.totalRecurringAmount))}
        subtitle="doações previstas /mês"
        icon={RefreshCw}
        iconBg="bg-[rgba(var(--spotlight-warning),0.1)]"
        iconColor="text-[rgb(var(--spotlight-warning))]"
      />
      <SummaryCard
        label="Valor médio"
        value={formatCurrency(String(summary.averageDonationAmount))}
        subtitle="por doação"
        icon={HandCoins}
        iconBg="bg-[rgba(var(--spotlight-success),0.1)]"
        iconColor="text-[rgb(var(--spotlight-success))]"
      />
```

Para:
```tsx
      <Can permission="VIEW_FINANCIAL_REPORTS">
        <SummaryCard
          label="Total recorrente"
          value={formatCurrency(String(summary.totalRecurringAmount))}
          subtitle="doações previstas /mês"
          icon={RefreshCw}
          iconBg="bg-[rgba(var(--spotlight-warning),0.1)]"
          iconColor="text-[rgb(var(--spotlight-warning))]"
        />
        <SummaryCard
          label="Valor médio"
          value={formatCurrency(String(summary.averageDonationAmount))}
          subtitle="por doação"
          icon={HandCoins}
          iconBg="bg-[rgba(var(--spotlight-success),0.1)]"
          iconColor="text-[rgb(var(--spotlight-success))]"
        />
      </Can>
```

- [ ] **Step 2: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donors` — 4 cards aparecem normalmente.
2. Remover `"VIEW_FINANCIAL_REPORTS"`, recarregar — confirmar que só "Total de doadores"/"Novos no mês" aparecem.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 17: Ocultar coluna "Recorrência" na tabela de doadores recorrentes

**Files:**
- Modify: `src/client/pages/donors/components/recurringDonorsTable.tsx`

**Interfaces:**
- Consumes: `useCampaignLayout` de `~/client/hooks/useCampaignLayout` (chamado em `RecurringDonorsTable` e em `RecurringDonorRow`, funções separadas no mesmo arquivo).

- [ ] **Step 1: Editar o arquivo**

Adicionar o import:
```tsx
import { useCampaignLayout } from "~/client/hooks/useCampaignLayout";
```

Em `RecurringDonorRow`, no início da função, adicionar:
```tsx
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");
```

De:
```tsx
      <Table.Cell>
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-foreground">
            {formatCurrency(String(donor.amount))}
          </span>
          <span className="text-xs text-muted-foreground">
            todo dia {donor.payDay}
          </span>
        </div>
      </Table.Cell>
      <Table.Cell>
        {(() => {
          const badge = PAYMENT_METHOD_BADGE[donor.paymentMethod];
```

Para:
```tsx
      {canViewFinancial && (
        <Table.Cell>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-foreground">
              {formatCurrency(String(donor.amount))}
            </span>
            <span className="text-xs text-muted-foreground">
              todo dia {donor.payDay}
            </span>
          </div>
        </Table.Cell>
      )}
      <Table.Cell>
        {(() => {
          const badge = PAYMENT_METHOD_BADGE[donor.paymentMethod];
```

Em `RecurringDonorsTable`, no início da função, adicionar:
```tsx
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");
```

De:
```tsx
            <Table.Head className="text-center">Notif.</Table.Head>
            <Table.Head>Recorrência</Table.Head>
            <Table.Head>Pagamento</Table.Head>
```

Para:
```tsx
            <Table.Head className="text-center">Notif.</Table.Head>
            {canViewFinancial && <Table.Head>Recorrência</Table.Head>}
            <Table.Head>Pagamento</Table.Head>
```

- [ ] **Step 2: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donors` (aba "Doadores recorrentes") — coluna "Recorrência" aparece.
2. Remover `"VIEW_FINANCIAL_REPORTS"`, recarregar — confirmar que a coluna some, "Pagamento" continua.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 18: Ocultar valor na tabela de doadores pontuais

**Files:**
- Modify: `src/client/pages/donors/components/oneTimeDonorsTable.tsx`

**Interfaces:**
- Consumes: `useCampaignLayout` de `~/client/hooks/useCampaignLayout`.

- [ ] **Step 1: Editar o arquivo**

Adicionar o import:
```tsx
import { useCampaignLayout } from "~/client/hooks/useCampaignLayout";
```

Em `OneTimeDonorRow`, logo após `const whatsAppHref = buildWhatsAppHref(donor.phone);`, adicionar:
```tsx
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");
```

De:
```tsx
      <Table.Cell>
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-foreground">
            {formatCurrency(String(donor.amount))}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatApiDate(donor.lastDonationAt)}
          </span>
        </div>
      </Table.Cell>
```

Para:
```tsx
      <Table.Cell>
        <div className="flex flex-col">
          {canViewFinancial && (
            <span className="text-sm font-semibold text-foreground">
              {formatCurrency(String(donor.amount))}
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {formatApiDate(donor.lastDonationAt)}
          </span>
        </div>
      </Table.Cell>
```

- [ ] **Step 2: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donors?tab=pontuais` — célula mostra valor + data.
2. Remover `"VIEW_FINANCIAL_REPORTS"`, recarregar — confirmar que só o valor some, data continua.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 19: Ocultar valor no modal de vincular embaixador

**Files:**
- Modify: `src/client/pages/donors/components/linkAmbassadorDialog.tsx`

**Interfaces:**
- Consumes: `useCampaignLayout` de `~/client/hooks/useCampaignLayout`.

- [ ] **Step 1: Editar o arquivo**

Adicionar o import:
```tsx
import { useCampaignLayout } from "~/client/hooks/useCampaignLayout";
```

Logo após `const [selectedAmbassadorId, setSelectedAmbassadorId] = useState("");`, adicionar:
```tsx
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");
```

De:
```tsx
                  <div className="flex items-center justify-between gap-4 border-t border-border pt-3 text-sm">
                    <div className="flex flex-col">
                      <span className="font-semibold text-foreground">
                        {formatCurrency(String(donor.amount))}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        todo dia {donor.payDay}
                      </span>
                    </div>
                    <Badge variant="neutral">
```

Para:
```tsx
                  <div className="flex items-center justify-between gap-4 border-t border-border pt-3 text-sm">
                    {canViewFinancial && (
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">
                          {formatCurrency(String(donor.amount))}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          todo dia {donor.payDay}
                        </span>
                      </div>
                    )}
                    <Badge variant="neutral">
```

- [ ] **Step 2: Verificar manualmente no browser**

1. `npm run dev`, abrir `/campaign/:id/donors`, clicar em "Vincular embaixador" num doador recorrente — modal mostra valor + badges.
2. Remover `"VIEW_FINANCIAL_REPORTS"`, recarregar, reabrir o modal — confirmar que só o valor some, badges continuam.
3. Reverter com `git checkout src/infra/gateways/campaign.ts`.

---

### Task 20: Separador sem órfão em `MetricCard` com `breakdown` vazio

**Files:**
- Modify: `src/client/pages/paymentStatements/components/metricCard/index.tsx:53-66`

**Interfaces:**
- Produces: `MetricCard` não renderiza mais `<Separator />` nem o bloco de breakdown quando `breakdown.length === 0` — pré-requisito da Task 9.

- [ ] **Step 1: Editar o arquivo**

De:
```tsx
      <Separator />
      <div className="flex flex-col gap-2 py-4">
        {breakdown.map((item) => (
          <div key={item.label} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <item.icon size={14} className="shrink-0 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">
                {item.label}
              </span>
            </div>
            <span className="text-xs text-foreground">{item.value}</span>
          </div>
        ))}
      </div>
```

Para:
```tsx
      {breakdown.length > 0 && (
        <>
          <Separator />
          <div className="flex flex-col gap-2 py-4">
            {breakdown.map((item) => (
              <div key={item.label} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <item.icon size={14} className="shrink-0 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">
                    {item.label}
                  </span>
                </div>
                <span className="text-xs text-foreground">{item.value}</span>
              </div>
            ))}
          </div>
        </>
      )}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: sem erros.

**Nota de ordem:** esta Task precisa ser aplicada **antes** da Task 9 (que passa `breakdown: []` para o card "Doadores" quando falta permissão).

---

### Task 21: Revisão final de todo o Plano 3

**Files:** nenhum arquivo novo — task de verificação ponta-a-ponta.

- [ ] **Step 1: Teste completo com permissão negada**

1. Em `src/infra/gateways/campaign.ts:277-281`, trocar para `PROJECT_ALL_PERMISSIONS.filter((p) => !["VIEW_FINANCIAL_REPORTS", "EXPORT_FINANCIAL_REPORTS"].includes(p))`.
2. `npm run dev`, navegar por Embaixadores, Inadimplentes, Doações, Recorrências, Doadores sem contribuição, Doações Mês a Mês — confirmar que nenhum valor em R$ aparece, mas todas as telas continuam acessíveis e sem erro no console.
3. Confirmar que as 3 rotas gerais (`/defaulters-report`, `/donations`, `/monthly-donors-report`, fora de campanha) continuam mostrando os valores normalmente (não afetadas).

- [ ] **Step 2: Teste dos 6 endpoints de export bloqueados**

Com o bypass do Step 1 ainda ativo, tentar acessar diretamente (nova aba) cada um dos 6 endpoints `/campaign/:id/api/ambassadors-export`, `/api/defaulters-export`, `/api/donations-export`, `/api/donors-export`, `/api/donors-without-donation-export`, `/api/monthly-donors-export` — confirmar que todos retornam erro (401), não o arquivo.

- [ ] **Step 3: Teste completo com todas as permissões**

Reverter com `git checkout src/infra/gateways/campaign.ts`, `npm run dev`, navegar por todas as telas — tudo deve voltar a aparecer como antes deste plano.

- [ ] **Step 4: Rodar typecheck final**

Run: `npm run typecheck`
Expected: sem erros.

Nenhum commit nesta task.
