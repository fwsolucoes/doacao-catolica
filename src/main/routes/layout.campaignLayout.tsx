import type { Route } from "+/layout.campaignLayout";
import { redirect } from "react-router";
import { PROJECT_ALL_PERMISSIONS } from "~/app/template/PROJECT_ALL_PERMISSIONS";
import { CampaignLayout } from "~/client/layouts/campaignLayout";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { getCampaignOverview } from "../factories/campaignOverview/getCampaignOverviewFactory";
import { getCampaign } from "../factories/campaign/getCampaignFactory";
import { getProjectPermissions } from "../factories/projectPermissions/getProjectPermissionsFactory";
import { getPaymentMetrics } from "../factories/paymentMetrics/getPaymentMetricsFactory";
import { getAccountWhatsappSettings } from "../factories/whatsapp/getAccountWhatsappSettingsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  let campaign: Awaited<ReturnType<typeof getCampaign.handle>>;
  try {
    campaign = await getCampaign.handle(adaptedRoute);
  } catch {
    throw redirect("/my-campaigns?noPermission=true");
  }

  const isOwner = user.accountId === campaign.accountId;
  const isSuperUser = user.id === "14692";
  const isMonthlyType =
    campaign.typeDonation === "BOTH" || campaign.typeDonation === "MONTHLY";

  let permissions: Awaited<ReturnType<typeof getProjectPermissions.handle>>;
  try {
    permissions =
      isOwner || isSuperUser
        ? {
            projectRole: { name: "Administrador" },
            projectPermissions: [...PROJECT_ALL_PERMISSIONS] as string[],
          }
        : await getProjectPermissions.handle(adaptedRoute, campaign.id);
  } catch {
    throw redirect("/my-campaigns?noPermission=true");
  }

  const bannerMetricsQuery = { ...adaptedRoute.query };
  delete bannerMetricsQuery.start_date;
  delete bannerMetricsQuery.end_date;
  delete bannerMetricsQuery.date_type;
  const bannerMetricsRoute = { ...adaptedRoute, query: bannerMetricsQuery };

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
  const isAdministrator =
    permissions.projectRole.name.trim().toLowerCase() === "administrador";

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
    isCampaignAdmin: isOwner || isSuperUser || isAdministrator,
    isMonthlyType,
    bannerTotalReceived: canViewFinancial ? (metrics?.released ?? null) : null,
    bannerTotalReceivedRaw: canViewFinancial
      ? (metrics?.releasedAmount ?? null)
      : null,
    whatsappSettings,
  };
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default CampaignLayout;
