import type { DonorHealthSearchParams } from "~/app/search/donorHealthSearchParams";
import { DonorHealth } from "~/domain/entities/donorHealth";
import type { DonorHealthGatewayDTO } from "~/domain/gateways/donorHealth";
import { HttpAdapter } from "../adapters/httpAdapter";
import { SchemaValidatorAdapter } from "../adapters/schemaValidatorAdapter";
import { webworkerApi } from "../http/webworkerApi";
import { externalDonorHealthSchema } from "../schemas/external/donorHealth";

class DonorHealthGateway implements DonorHealthGatewayDTO {
  async getDonorHealth(
    accountReference: string,
    searchParams: DonorHealthSearchParams,
  ): Promise<DonorHealth> {
    let url = `/accounts/${accountReference}/reports/donor-health`;
    url += searchParams.toExternal(["page", "pageLimit"]);

    const apiResponse = await webworkerApi.get(url);

    if (!apiResponse.success) throw HttpAdapter.badGateway(apiResponse.message);

    const { data } = new SchemaValidatorAdapter(externalDonorHealthSchema).validate(
      apiResponse.response,
    );
    const { meta, summary } = data;

    return DonorHealth.restore({
      windowMonths: meta.months,
      lapseMonths: meta.lapse_months,
      cancelHistoryReliableFrom: meta.cancel_history_reliable_from,
      summary: {
        lastClosedMonth: summary.last_closed_month,
        revenue: summary.revenue,
        revenueYoyPct: summary.revenue_yoy_pct,
        donors: summary.donors,
        donorsYoyPct: summary.donors_yoy_pct,
        loyalDonors: summary.loyal_donors,
        loyalSharePct: summary.loyal_share_pct,
        newLapsesLast12m: summary.new_lapses_last_12m,
        canceledLast12m: summary.canceled_formal_last_12m,
      },
      months: data.months.map((month) => ({
        month: month.month,
        isPartial: month.is_partial,
        revenueTotal: month.revenue_total,
        revenueBoleto: month.revenue_by_type.bank_slip,
        revenuePix: month.revenue_by_type.pix,
        revenueCard: month.revenue_by_type.credit_card,
        revenueAutomaticPix: month.revenue_by_type.automatic_pix,
        donations: month.donations,
        donors: month.donors,
        loyalDonors: month.loyal_donors,
        newLapses: month.new_lapses,
        lapsesWithoutReturn: month.lapses_no_return,
        recovered: month.recovered,
        subscriptionsNew: month.new_subscriptions,
        subscriptionsCanceledHistory: month.canceled_subscriptions_history,
        subscriptionsCanceledEstimate: month.canceled_subscriptions_estimate,
      })),
    });
  }
}

export { DonorHealthGateway };
