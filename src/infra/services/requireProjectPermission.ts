import { redirect } from "react-router";
import { PROJECT_ALL_PERMISSIONS } from "~/app/template/PROJECT_ALL_PERMISSIONS";
import { HttpAdapter } from "~/infra/adapters/httpAdapter";
import { getCampaign } from "~/main/factories/campaign/getCampaignFactory";
import { getProjectPermissions } from "~/main/factories/projectPermissions/getProjectPermissionsFactory";
import type { RouteDTO } from "~/main/types/route";
import type { User } from "~/main/types/user";

type PermissionType = (typeof PROJECT_ALL_PERMISSIONS)[number];

const SUPER_USER_ID = "14692";

async function resolveProjectPermissions(adaptedRoute: RouteDTO, user: User) {
  const campaign = await getCampaign.handle(adaptedRoute);
  const isOwner = user.accountId === campaign.accountId;
  const isSuperUser = user.id === SUPER_USER_ID;

  const projectPermissions =
    isOwner || isSuperUser
      ? [...PROJECT_ALL_PERMISSIONS]
      : (await getProjectPermissions.handle(adaptedRoute, campaign.id))
          .projectPermissions;

  return { campaign, projectPermissions };
}

/**
 * Guarda de permissão para rotas 100% financeiras navegáveis pelo browser
 * (ex.: Transferências, Métricas Shalom) que não têm conteúdo não financeiro
 * a preservar — diferente do padrão usado no Dashboard, onde só partes da
 * tela são ocultadas via <Can>. Redireciona para o Dashboard da campanha
 * quando a permissão falta.
 */
async function requireProjectPermission(
  adaptedRoute: RouteDTO,
  user: User,
  permission: PermissionType,
) {
  const { campaign, projectPermissions } = await resolveProjectPermissions(
    adaptedRoute,
    user,
  );

  if (!projectPermissions.includes(permission)) {
    throw redirect(`/campaign/${campaign.id}/home?financialAccessDenied=true`);
  }

  return campaign;
}

/**
 * Guarda para actions restritas a dono da campanha/superusuário (ex.:
 * gerenciar colaboradores — convidar, trocar função, remover acesso).
 * Não depende de `projectPermissions`: nenhuma chave em
 * PROJECT_ALL_PERMISSIONS cobre esse caso hoje, de propósito — só
 * isOwner/isSuperUser pode, nunca um colaborador via permissão granular.
 */
async function requireCampaignAdmin(adaptedRoute: RouteDTO, user: User) {
  const campaign = await getCampaign.handle(adaptedRoute);
  const isOwner = user.accountId === campaign.accountId;
  const isSuperUser = user.id === SUPER_USER_ID;

  if (!isOwner && !isSuperUser) {
    throw HttpAdapter.unauthorized(
      "Apenas o dono da campanha pode gerenciar colaboradores.",
    );
  }

  return campaign;
}

/**
 * Guarda de permissão para endpoints `api.*.ts` consumidos via fetch+blob
 * (downloads/exportações) — nunca usar `redirect` aqui: o fetch do
 * frontend segue o redirect silenciosamente e entregaria o HTML da página
 * de destino como se fosse o arquivo exportado. Lança uma Response 401
 * real, que o padrão `if (!response.ok)` dos botões de export já trata
 * com toast de erro.
 */
async function requireProjectPermissionApi(
  adaptedRoute: RouteDTO,
  user: User,
  permission: PermissionType,
) {
  const { projectPermissions } = await resolveProjectPermissions(
    adaptedRoute,
    user,
  );

  if (!projectPermissions.includes(permission)) {
    throw HttpAdapter.unauthorized(
      "Você não tem permissão para exportar este relatório.",
    );
  }
}

export {
  requireProjectPermission,
  requireProjectPermissionApi,
  requireCampaignAdmin,
  resolveProjectPermissions,
};
