import { redirect } from "react-router";
import type { Route } from "+/route.campaign.messageRules";
import { MessageRulesPage } from "~/client/pages/messageRules";
import { ErrorBoundaryPage } from "~/client/pages/errorBoundary";
import { DecodeActionAdapter } from "~/infra/adapters/decodeAction";
import { ErrorHandlerAdapter } from "~/infra/adapters/errorHandlerAdapter";
import { HttpAdapter } from "~/infra/adapters/httpAdapter";
import { RouteAdapter } from "~/infra/adapters/routeAdapter";
import { AuthService } from "~/infra/services/authService";
import { blockDonorRelationshipManagerAccess } from "~/infra/services/requireProjectPermission";
import { createNotificationSetting } from "../factories/notificationSetting/createNotificationSettingFactory";
import { listNotificationSettings } from "../factories/notificationSetting/listNotificationSettingsFactory";
import { deleteNotificationSetting } from "../factories/notificationSetting/deleteNotificationSettingFactory";
import { toggleNotificationSetting } from "../factories/notificationSetting/toggleNotificationSettingFactory";
import { updateNotificationSetting } from "../factories/notificationSetting/updateNotificationSettingFactory";
import { getAccountWhatsappSettings } from "../factories/whatsapp/getAccountWhatsappSettingsFactory";

export async function loader(args: Route.LoaderArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  const notificationSettings =
    await listNotificationSettings.handle(adaptedRoute);
  const whatsappSettings = await getAccountWhatsappSettings.handle(adaptedRoute);
  return { notificationSettings, whatsappSettings };
}

export async function action(args: Route.ActionArgs) {
  const adaptedRoute = await RouteAdapter.adaptRoute(args);
  const user = await AuthService.getAuthStorage(adaptedRoute);
  if (!user) throw redirect("/sign-in");
  await blockDonorRelationshipManagerAccess(adaptedRoute, user);

  const _action = await DecodeActionAdapter.decode(adaptedRoute.request);

  try {
    switch (_action) {
      case "createNotificationSetting":
        return await createNotificationSetting.handle(adaptedRoute);
      case "updateNotificationSetting":
        return await updateNotificationSetting.handle(adaptedRoute);
      case "deleteNotificationSetting":
        return await deleteNotificationSetting.handle(adaptedRoute);
      case "toggleNotificationSetting":
        return await toggleNotificationSetting.handle(adaptedRoute);
      default:
        throw HttpAdapter.badRequest("Action not implemented");
    }
  } catch (error) {
    return ErrorHandlerAdapter.handleAsData(error);
  }
}

export function ErrorBoundary() {
  return <ErrorBoundaryPage />;
}

export default function MessageRulesRoute() {
  return <MessageRulesPage />;
}
