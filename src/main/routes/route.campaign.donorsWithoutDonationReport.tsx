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

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function DonorsWithoutDonationReportRoute() {
  return <DonorsWithoutDonationReportPage />;
}
