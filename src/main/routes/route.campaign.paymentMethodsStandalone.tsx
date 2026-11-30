import { redirect } from "react-router";
import { PaymentMethodsPage } from "~/client/pages/paymentMethods";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { paymentMethodFactory } from "~/main/factories/paymentMethod/paymentMethodFactory";
import type { Route } from "./+types/route.campaign.paymentMethodsStandalone";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  return paymentMethodFactory.handleLoader(adaptedRoute);
}

export async function action(args: Route.ActionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  return paymentMethodFactory.handleAction(adaptedRoute);
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function PaymentMethodsRoute() {
  return <PaymentMethodsPage />;
}
