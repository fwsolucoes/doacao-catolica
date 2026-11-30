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
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function DefaultersReportRoute() {
  return <DefaultersReportPage />;
}
