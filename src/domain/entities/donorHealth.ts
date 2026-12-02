import { formatCurrency } from "~/lib/formatCurrency";

type DonorHealthMonth = {
  /** YYYY-MM */
  month: string;
  /** mês corrente, ainda não fechado */
  isPartial: boolean;
  revenueTotal: number;
  revenueBoleto: number;
  revenuePix: number;
  revenueCard: number;
  revenueAutomaticPix: number;
  donations: number;
  donors: number;
  // null = sem dados calculáveis no mês (exibido como "–", nunca como zero)
  loyalDonors: number | null;
  newLapses: number | null;
  lapsesWithoutReturn: number | null;
  recovered: number | null;
  subscriptionsNew: number;
  /** cancelamentos pelo histórico — null quando o histórico não cobre o mês */
  subscriptionsCanceledHistory: number | null;
  /** cancelamentos estimados — usados quando não há histórico */
  subscriptionsCanceledEstimate: number | null;
};

/** Indicadores do último mês fechado, já calculados pela API. */
type DonorHealthSummary = {
  /** YYYY-MM */
  lastClosedMonth: string | null;
  revenue: number | null;
  revenueYoyPct: number | null;
  donors: number | null;
  donorsYoyPct: number | null;
  loyalDonors: number | null;
  loyalSharePct: number | null;
  newLapsesLast12m: number | null;
  canceledLast12m: number | null;
};

type DonorHealthProps = {
  /** janela do relatório em meses (parâmetro `months`) */
  windowMonths: number;
  /**
   * meses sem doar para considerar lapso (parâmetro `lapse_months`).
   * A API usa a mesma janela para o doador fiel.
   */
  lapseMonths: number;
  /** YYYY-MM — antes disso os cancelamentos são estimados */
  cancelHistoryReliableFrom: string | null;
  summary: DonorHealthSummary;
  /** ordenados do mais antigo para o mais recente */
  months: DonorHealthMonth[];
};

const MONTH_ABBREVIATIONS = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

const EMPTY_VALUE = "–";

function formatMonth(month: string): string {
  const [year, monthNumber] = month.split("-");
  const abbreviation = MONTH_ABBREVIATIONS[Number(monthNumber) - 1] ?? monthNumber;
  return `${abbreviation}/${year.slice(-2)}`;
}

function previousYearMonth(month: string): string {
  const [year, monthNumber] = month.split("-");
  return `${Number(year) - 1}-${monthNumber}`;
}

function formatInteger(value: number | null): string {
  return value === null ? EMPTY_VALUE : value.toLocaleString("pt-BR");
}

function formatMoney(value: number): string {
  return formatCurrency(String(value));
}

function formatPercent(value: number, signed = false): string {
  const formatted = value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return signed && value > 0 ? `+${formatted}%` : `${formatted}%`;
}

function canceledOf(month: DonorHealthMonth) {
  const isEstimate = month.subscriptionsCanceledHistory === null;
  const value = isEstimate
    ? month.subscriptionsCanceledEstimate
    : month.subscriptionsCanceledHistory;
  return { value, isEstimate: isEstimate && value !== null };
}

const NUMBER_WORDS: Record<number, string> = {
  1: "um", 2: "dois", 3: "três", 4: "quatro", 5: "cinco", 6: "seis",
  7: "sete", 8: "oito", 9: "nove", 10: "dez", 11: "onze", 12: "doze",
};

function monthsInWords(count: number): string {
  return `${NUMBER_WORDS[count] ?? count} ${count === 1 ? "mês" : "meses"}`;
}

class DonorHealth {
  readonly windowMonths: number;
  readonly lapseMonths: number;
  readonly cancelHistoryReliableFrom: string | null;
  readonly summary: DonorHealthSummary;
  readonly months: DonorHealthMonth[];

  private constructor(props: DonorHealthProps) {
    this.windowMonths = props.windowMonths;
    this.lapseMonths = props.lapseMonths;
    this.cancelHistoryReliableFrom = props.cancelHistoryReliableFrom;
    this.summary = props.summary;
    this.months = props.months;
  }

  static restore(props: DonorHealthProps): DonorHealth {
    return new DonorHealth(props);
  }

  private findMonth(month: string): DonorHealthMonth | undefined {
    return this.months.find((item) => item.month === month);
  }

  private buildRevenueTrend(): string | null {
    const { lastClosedMonth, revenue, revenueYoyPct } = this.summary;
    if (!lastClosedMonth || revenue === null || revenueYoyPct === null) return null;

    const previousMonth = previousYearMonth(lastClosedMonth);
    const previous = this.findMonth(previousMonth);
    const direction = revenueYoyPct < 0 ? "caiu" : "subiu";

    // mesmo mês do ano anterior dentro da janela → mostra os dois valores
    if (previous && previous.revenueTotal > 0) {
      return `A receita mensal ${direction} de ${formatMoney(previous.revenueTotal)} em ${formatMonth(
        previousMonth,
      )} para ${formatMoney(revenue)} em ${formatMonth(lastClosedMonth)}.`;
    }

    return `A receita mensal ${direction} ${formatPercent(Math.abs(revenueYoyPct))} entre ${formatMonth(
      previousMonth,
    )} e ${formatMonth(lastClosedMonth)}.`;
  }

  private buildLastClosedMonth() {
    const summary = this.summary;
    if (!summary.lastClosedMonth) return null;

    const yoyCaption = (value: number | null) =>
      value === null
        ? "Sem dados do mesmo mês do ano anterior"
        : `${formatPercent(value, true)} vs. mesmo mês do ano anterior`;

    return {
      label: formatMonth(summary.lastClosedMonth),
      revenueTrend: this.buildRevenueTrend(),
      kpis: {
        revenue: {
          value: summary.revenue === null ? EMPTY_VALUE : formatMoney(summary.revenue),
          variation: summary.revenueYoyPct,
          caption: yoyCaption(summary.revenueYoyPct),
        },
        donors: {
          value: formatInteger(summary.donors),
          variation: summary.donorsYoyPct,
          caption: yoyCaption(summary.donorsYoyPct),
        },
        loyalDonors: {
          value: formatInteger(summary.loyalDonors),
          caption:
            summary.loyalSharePct === null
              ? EMPTY_VALUE
              : `${formatPercent(summary.loyalSharePct)} dos doadores do mês`,
        },
        newLapses: {
          value: formatInteger(summary.newLapsesLast12m),
          caption: `${formatInteger(summary.canceledLast12m)} cancelamentos formais em 12 meses`,
        },
      },
    };
  }

  toJson() {
    const first = this.months.at(0);
    const last = this.months.at(-1);
    const hasPartialMonth = !!last?.isPartial;

    return {
      windowMonths: this.windowMonths,
      lapseMonths: this.lapseMonths,
      lapseMonthsInWords: monthsInWords(this.lapseMonths),
      cancelHistoryReliableFromLabel: this.cancelHistoryReliableFrom
        ? formatMonth(this.cancelHistoryReliableFrom)
        : null,
      hasEstimatedCancellations: this.months.some((month) => canceledOf(month).isEstimate),
      hasPartialMonth,
      periodLabel:
        first && last
          ? `${this.months.length} meses · ${formatMonth(first.month)} a ${formatMonth(last.month)}`
          : "",
      lastClosedMonth: this.buildLastClosedMonth(),
      // séries brutas para os gráficos (o cliente só desenha)
      chart: this.months.map((month) => ({
        label: formatMonth(month.month),
        isPartial: month.isPartial,
        revenueBoleto: month.revenueBoleto,
        revenuePix: month.revenuePix,
        revenueCard: month.revenueCard,
        revenueAutomaticPix: month.revenueAutomaticPix,
        donors: month.donors,
        loyalDonors: month.loyalDonors,
        newLapses: month.newLapses,
        lapsesWithoutReturn: month.lapsesWithoutReturn,
        recovered: month.recovered,
        subscriptionsNew: month.subscriptionsNew,
        subscriptionsCanceled: canceledOf(month).value,
      })),
      // linhas formatadas para a tabela "Dados mensais"
      rows: this.months.map((month) => ({
        month: month.month,
        label: month.isPartial
          ? `${formatMonth(month.month)} (parcial)`
          : formatMonth(month.month),
        revenueTotal: formatMoney(month.revenueTotal),
        revenueBoleto: formatMoney(month.revenueBoleto),
        revenuePix: formatMoney(month.revenuePix),
        revenueCard: formatMoney(month.revenueCard),
        revenueAutomaticPix: formatMoney(month.revenueAutomaticPix),
        donations: formatInteger(month.donations),
        donors: formatInteger(month.donors),
        loyalDonors: formatInteger(month.loyalDonors),
        newLapses: formatInteger(month.newLapses),
        lapsesWithoutReturn: formatInteger(month.lapsesWithoutReturn),
        recovered: formatInteger(month.recovered),
        subscriptionsNew: formatInteger(month.subscriptionsNew),
        subscriptionsCanceled: canceledOf(month).isEstimate
          ? `≈ ${formatInteger(canceledOf(month).value)}`
          : formatInteger(canceledOf(month).value),
      })),
    };
  }
}

type DonorHealthJson = ReturnType<DonorHealth["toJson"]>;

export { DonorHealth };
export type { DonorHealthJson, DonorHealthMonth, DonorHealthProps, DonorHealthSummary };
