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

  const permissions =
    isOwner || isSuperUser
      ? {
          projectRole: { name: "Administrador" },
          projectPermissions: [...PROJECT_ALL_PERMISSIONS] as string[],
        }
      : await getProjectPermissions.handle(adaptedRoute, campaign.id);

  return {
    campaign,
    projectRole: permissions.projectRole,
    projectPermissions: permissions.projectPermissions,
  };
}

const DONOR_RELATIONSHIP_MANAGER_ROLE_NAME = "gestor de relacionamento com doadores";

/**
 * Bloqueia rotas inteiras para o perfil "Gestor de Relacionamento com
 * Doadores" (ex.: Sorteios, Mensagens) — mesmo valor/normalização já usados
 * em `src/client/layouts/campaignLayout/components/sidebar/index.tsx` para
 * esconder o item de menu. Redireciona para o Dashboard da campanha.
 */
async function blockDonorRelationshipManagerAccess(
  adaptedRoute: RouteDTO,
  user: User,
) {
  const { campaign, projectRole } = await resolveProjectPermissions(
    adaptedRoute,
    user,
  );

  const isDonorRelationshipManager =
    projectRole.name.trim().toLowerCase() === DONOR_RELATIONSHIP_MANAGER_ROLE_NAME;

  if (isDonorRelationshipManager) {
    throw redirect(`/campaign/${campaign.id}/home`);
  }
}

/**
 * Mesma checagem de `blockDonorRelationshipManagerAccess`, mas para
 * endpoints `api.*.ts` consumidos via fetch+blob (downloads/exportações) —
 * nunca usar `redirect` aqui pelo mesmo motivo de `requireProjectPermissionApi`.
 */
async function blockDonorRelationshipManagerAccessApi(
  adaptedRoute: RouteDTO,
  user: User,
) {
  const { projectRole } = await resolveProjectPermissions(adaptedRoute, user);

  const isDonorRelationshipManager =
    projectRole.name.trim().toLowerCase() === DONOR_RELATIONSHIP_MANAGER_ROLE_NAME;

  if (isDonorRelationshipManager) {
    throw HttpAdapter.unauthorized(
      "Você não tem permissão para exportar este relatório.",
    );
  }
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

const ADMINISTRATOR_ROLE_NAME = "administrador";

/**
 * Guarda para actions restritas a quem administra a campanha (ex.:
 * gerenciar colaboradores — convidar, trocar função, remover acesso).
 * Dono/superusuário sempre passam (role sintético "Administrador" via
 * `resolveProjectPermissions`); um colaborador só passa se o project role
 * atribuído a ele pelo dono for literalmente "Administrador" — nunca por
 * permissão granular (não há chave em PROJECT_ALL_PERMISSIONS pra isso,
 * de propósito) nem por autopromoção via "Alterar função", que também
 * passa por esta mesma guarda.
 */
async function requireCampaignAdmin(adaptedRoute: RouteDTO, user: User) {
  const { campaign, projectRole } = await resolveProjectPermissions(
    adaptedRoute,
    user,
  );

  const isAdministrator =
    projectRole.name.trim().toLowerCase() === ADMINISTRATOR_ROLE_NAME;

  if (!isAdministrator) {
    throw HttpAdapter.unauthorized(
      "Apenas administradores podem gerenciar colaboradores.",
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
  blockDonorRelationshipManagerAccess,
  blockDonorRelationshipManagerAccessApi,
};
