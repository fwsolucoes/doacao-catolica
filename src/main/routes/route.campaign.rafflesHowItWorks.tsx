import { redirect } from "react-router";
import type { Route } from "+/route.campaign.rafflesHowItWorks";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RafflesHowItWorksPage } from "~/client/pages/rafflesHowItWorks";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  return null;
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function RafflesHowItWorksRoute() {
  return <RafflesHowItWorksPage />;
}
