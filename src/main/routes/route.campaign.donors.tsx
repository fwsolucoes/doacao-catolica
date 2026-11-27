import type { Route } from "+/route.campaign.donors";
import { redirect } from "react-router";
import { DonorsPage } from "~/client/pages/donors";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { DecodeRequestBodyAdapter } from "~/infra/adapters/decodeRequestBodyAdapter";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { HttpAdapter } from "~/infra/adapters/httpAdapter";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { resolveProjectPermissions } from "~/infra/services/requireProjectPermission";
import { getPageUrl } from "~/lib/getPageUrl";
import { disableRecurrence } from "../factories/disableRecurrence/disableRecurrenceFactory";
import { enableRecurrence } from "../factories/enableRecurrence/enableRecurrenceFactory";
import { listOneTimeDonors } from "../factories/listOneTimeDonors/listOneTimeDonorsFactory";
import { listRecurringDonors } from "../factories/listRecurringDonors/listRecurringDonorsFactory";
import { generatePaymentBooklet } from "../factories/generatePaymentBooklet/generatePaymentBookletFactory";
import { generateUpcomingPayments } from "../factories/generateUpcomingPayments/generateUpcomingPaymentsFactory";
import { getDonorsSummary } from "../factories/getDonorsSummary/getDonorsSummaryFactory";
import { linkAmbassador } from "../factories/linkAmbassador/linkAmbassadorFactory";
import { updateRecurrence } from "../factories/updateRecurrence/updateRecurrenceFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const tab = adaptedRoute.query.tab ?? "recorrentes";

  const [summary, donors, oneTimeDonors, { projectPermissions }] = await Promise.all([
    getDonorsSummary.handle(adaptedRoute),
    listRecurringDonors.handle(adaptedRoute),
    tab === "pontuais" ? listOneTimeDonors.handle(adaptedRoute) : null,
    resolveProjectPermissions(adaptedRoute, user),
  ]);

  const canViewFinancial = projectPermissions.includes("VIEW_FINANCIAL_REPORTS");

  return {
    summary: canViewFinancial
      ? summary
      : { ...summary, totalRecurringAmount: 0, averageDonationAmount: 0 },
    donors: {
      ...donors,
      data: donors.data.map((donor) =>
        canViewFinancial ? donor : { ...donor, amount: 0 },
      ),
    },
    oneTimeDonors: oneTimeDonors
      ? {
          ...oneTimeDonors,
          data: oneTimeDonors.data.map((donor) =>
            canViewFinancial ? donor : { ...donor, amount: 0 },
          ),
        }
      : oneTimeDonors,
    currentUrl: getPageUrl(args.request).toString(),
  };
}

export async function action(args: Route.ActionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);

  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");

  const { _action } = await DecodeRequestBodyAdapter.decode(
    adaptedRoute.request.clone(),
  );

  try {
    switch (_action) {
      case "updateRecurrence":
        await updateRecurrence.handle(adaptedRoute);
        return {
          toast: {
            message: "Recorrência atualizada com sucesso!",
            type: "success" as const,
          },
        };

      case "generateUpcomingPayments":
        await generateUpcomingPayments.handle(adaptedRoute);
        return {
          toast: {
            message: "Pagamentos gerados com sucesso!",
            type: "success" as const,
          },
        };

      case "generatePaymentBooklet": {
        const urlResponse = await generatePaymentBooklet.handle(adaptedRoute);
        return {
          urlResponse,
          toast: {
            message: "Carnê gerado com sucesso!",
            type: "success" as const,
          },
        };
      }

      case "disableRecurrence":
        await disableRecurrence.handle(adaptedRoute);
        return {
          toast: {
            message: "Recorrência cancelada com sucesso!",
            type: "success" as const,
          },
        };

      case "enableRecurrence":
        await enableRecurrence.handle(adaptedRoute);
        return {
          toast: {
            message: "Recorrência ativada com sucesso!",
            type: "success" as const,
          },
        };

      case "linkAmbassador":
        await linkAmbassador.handle(adaptedRoute);
        return {
          toast: {
            message: "Embaixador vinculado com sucesso!",
            type: "success" as const,
          },
        };

      default:
        throw HttpAdapter.badRequest(`Ação desconhecida: ${_action}`);
    }
  } catch (error) {
    return ErrorHandlerAdapter.handleAsData(error);
  }
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function DonorsRoute() {
  return <DonorsPage />;
}
