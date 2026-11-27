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
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function MonthlyDonorsReportRoute() {
  return <MonthlyDonorsReportPage />;
}
