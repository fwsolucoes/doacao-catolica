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
    recurrence: canViewFinancial
      ? recurrence
      : {
          ...recurrence,
          months: recurrence.months.map((m) => ({ ...m, recurringAmount: 0 })),
        },
  };
}

export default function CampaignHomeRoute() {
  return <CampaignHomePage />;
}
