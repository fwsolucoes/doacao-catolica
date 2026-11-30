import {
  AlertTriangle,
  Banknote,
  Hourglass,
  TriangleAlert,
  DollarSign,
  Download,
  Globe,
  RefreshCw,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { useCallback, useState } from "react";
import { useLoaderData, useLocation, useParams } from "react-router";
import type { DonationsLoader } from "~/client/types/paymentStatementsLoader";
import { Button } from "~/client/components/ui/button";
import { getMonthDates } from "~/lib/getMonthDates";
import { MetricCard } from "./components/metricCard";
import type { MetricCardProps } from "./components/metricCard";
import { PaymentsTable } from "./components/paymentsTable";
import { PERIOD_OPTIONS, PeriodSelect } from "./components/periodSelect";

function formatIsoDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

function formatPeriodRange(startDate: string | null, endDate: string | null): string {
  if (!startDate || !endDate) return "Data personalizada";
  return `${formatIsoDate(startDate)} a ${formatIsoDate(endDate)}`;
}

function DonationsPage() {
  const { metrics, summary, canViewFinancial, canExportFinancial } = useLoaderData<DonationsLoader>();
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const openFilterDrawer = useCallback(() => setFilterDrawerOpen(true), []);

  const { campaignId } = useParams<{ campaignId: string }>();
  const location = useLocation();

  function downloadReport() {
    const sp = new URLSearchParams(location.search);
    const { firstDayOfMonth, lastDayOfMonth } = getMonthDates(0);
    if (!sp.get("start_date")) {
      sp.set("start_date", firstDayOfMonth);
      sp.set("end_date", lastDayOfMonth);
    }
    window.open(`/campaign/${campaignId}/api/donations-export?${sp.toString()}`, "_blank");
  }

  const searchParams = new URLSearchParams(location.search);
  const period = searchParams.get("period") ?? "currentMonth";
  const periodLabel =
    period === "custom"
      ? formatPeriodRange(searchParams.get("start_date"), searchParams.get("end_date"))
      : (PERIOD_OPTIONS.find((o) => o.value === period)?.label ?? "Mês atual");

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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl font-semibold tracking-tight text-(--text-heading)">
            Doações
          </h1>
          <p className="text-sm text-muted-foreground">
            Exibindo período de{" "}
            <span className="font-medium text-foreground">{periodLabel}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <PeriodSelect onCustomSelect={openFilterDrawer} />
          {canExportFinancial && (
            <Button variant="outline" className="text-foreground" onClick={downloadReport}>
              <Download size={16} />
              Exportar
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map((card) => (
          <MetricCard key={card.label} {...card} />
        ))}
      </div>

      <PaymentsTable filterDrawerOpen={filterDrawerOpen} onFilterDrawerOpenChange={setFilterDrawerOpen} />
    </div>
  );
}

export { DonationsPage };
