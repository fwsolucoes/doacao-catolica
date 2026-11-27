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
          summary: {
            ...dashboard.summary,
            totalRecurringAmount: 0,
            totalRaisedAmount: 0,
          },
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
            totalRaisedAmount: "",
          })),
        },
    regions,
    showRegionFilter,
  };
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function AmbassadorsReportRoute() {
  return <AmbassadorsReportPage />;
}
