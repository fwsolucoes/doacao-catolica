import {
  Ban,
  BellOff,
  BellRing,
  CalendarSync,
  Eye,
  MoreHorizontal,
  Pencil,
  Receipt,
  ReceiptText,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useFetcher, useParams } from "react-router";
import { useCampaignLayout } from "~/client/hooks/useCampaignLayout";
import type { DonorsLoader } from "~/client/types/donorsLoader";
import { Avatar, AvatarFallback } from "~/client/components/ui/avatar";
import { Badge } from "~/client/components/ui/badge";
import { Button } from "~/client/components/ui/button";
import { Card } from "~/client/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/client/components/ui/popover";
import { Table } from "~/client/components/ui/table";
import { TablePagination } from "~/client/components/ui/table-pagination";
import { WhatsAppIcon } from "~/client/components/ui/whatsapp-icon";
import { formatCurrency } from "~/lib/formatCurrency";
import { getInitials } from "~/lib/getInitials";
import { buildWhatsAppHref } from "~/lib/buildWhatsAppHref";
import { useRoot } from "~/client/hooks/useRoot";
import type { DialogState, DonorRow } from "./donorsTable";

const PAYMENT_METHOD_BADGE: Record<
  string,
  { variant: "violet" | "success" | "amber" | "navy"; label: string }
> = {
  automatic_pix: { variant: "violet", label: "Pix Automático" },
  pix: { variant: "success", label: "Pix" },
  bank_slip: { variant: "amber", label: "Boleto" },
  credit_card: { variant: "navy", label: "Cartão de Crédito" },
};

function formatApiDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  return dateStr.split(" ")[0];
}

type ActionsPopoverProps = {
  donor: DonorRow;
  currentUrl: string;
  onEditRecurrence: () => void;
  onGenerateUpcoming: () => void;
  onGenerateBooklet: () => void;
  onCancelRecurrence: () => void;
  onEnableRecurrence: () => void;
  onLinkAmbassador: () => void;
};

function ActionsPopover({
  donor,
  currentUrl,
  onEditRecurrence,
  onGenerateUpcoming,
  onGenerateBooklet,
  onCancelRecurrence,
  onEnableRecurrence,
  onLinkAmbassador,
}: ActionsPopoverProps) {
  const { campaignId } = useParams<{ campaignId: string }>();
  const { environmentVariables, user } = useRoot();
  const [open, setOpen] = useState(false);
  const contactFetcher = useFetcher<{ contactId: string }>();
  const prevFetcherState = useRef<string>("idle");

  const donationsHref = `/campaign/${campaignId}/donations?customer_reference=${donor.customerReference}&start_date=1980-01-01&end_date=2099-12-31&period=custom`;
  const whatsAppHref = buildWhatsAppHref(donor.phone);

  useEffect(() => {
    if (
      prevFetcherState.current === "loading" &&
      contactFetcher.state === "idle" &&
      contactFetcher.data?.contactId
    ) {
      const href = `${environmentVariables.SANCTON_CRM_PANEL_URL}/api/auth/token?token=${user?.token ?? ""}&redirect=/contact/${contactFetcher.data.contactId}?redirectBack=${encodeURIComponent(currentUrl)}`;
      window.location.href = href;
    }
    prevFetcherState.current = contactFetcher.state;
  }, [
    contactFetcher.state,
    contactFetcher.data,
    environmentVariables.SANCTON_CRM_PANEL_URL,
    user?.token,
    currentUrl,
  ]);

  function openDialog(fn: () => void) {
    setOpen(false);
    fn();
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground"
        >
          <MoreHorizontal size={18} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-1.5" align="end" sideOffset={4}>
        <Button
          variant="ghost"
          className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
          disabled={contactFetcher.state === "loading"}
          onClick={() =>
            contactFetcher.load(
              `/api/donatorContact?donatorsId=${donor.customerReference}`,
            )
          }
        >
          <Pencil size={16} />
          {contactFetcher.state === "loading" ? "Aguarde..." : "Editar doador"}
        </Button>
        <Button
          variant="ghost"
          className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
          asChild
        >
          <Link to={donationsHref}>
            <Eye size={16} />
            Ver doações
          </Link>
        </Button>
        <Button
          variant="ghost"
          className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
          onClick={() => openDialog(onLinkAmbassador)}
        >
          <UserPlus size={16} />
          Vincular embaixador
        </Button>
        {donor.status ? (
          <>
            <Button
              variant="ghost"
              className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
              onClick={() => openDialog(onEditRecurrence)}
            >
              <Pencil size={16} />
              Editar recorrência
            </Button>
            <Button
              variant="ghost"
              className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
              onClick={() => openDialog(onGenerateUpcoming)}
            >
              <Receipt size={16} />
              Gerar próximas cobranças
            </Button>
            {donor.paymentMethod === "bank_slip" && (
              <Button
                variant="ghost"
                className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
                onClick={() => openDialog(onGenerateBooklet)}
              >
                <ReceiptText size={16} />
                Gerar carnê
              </Button>
            )}
            {whatsAppHref && (
              <Button
                variant="ghost"
                className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
                asChild
              >
                <a
                  href={whatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsAppIcon size={16} />
                  Falar no WhatsApp
                </a>
              </Button>
            )}
            <div className="my-1 h-px bg-muted" />
            <Button
              variant="ghost"
              className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-destructive hover:bg-muted"
              onClick={() => openDialog(onCancelRecurrence)}
            >
              <Ban size={16} />
              Cancelar recorrência
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
            onClick={() => openDialog(onEnableRecurrence)}
          >
            <CalendarSync size={16} />
            Ativar recorrência
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

type RecurringDonorRowProps = {
  donor: DonorRow;
  currentUrl: string;
  setDialog: (state: DialogState) => void;
};

function RecurringDonorRow({
  donor,
  currentUrl,
  setDialog,
}: RecurringDonorRowProps) {
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");

  return (
    <Table.Row>
      <Table.Cell>
        <div className="flex items-center gap-3.5">
          <Avatar size="lg">
            <AvatarFallback className="bg-sidebar-accent-foreground/10 text-xs font-bold text-sidebar-accent-foreground">
              {getInitials(donor.name)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm text-foreground">{donor.name}</span>
            <span className="font-mono text-xs text-muted-foreground">
              {donor.cpf ?? "—"}
            </span>
          </div>
        </div>
      </Table.Cell>
      <Table.Cell>
        <div className="flex flex-col">
          <span className="text-sm text-foreground">{donor.email ?? "—"}</span>
          <span className="text-xs text-muted-foreground">
            {donor.phone ?? "—"}
          </span>
        </div>
      </Table.Cell>
      <Table.Cell className="text-sm text-foreground">
        {donor.donationsLast12Months}
      </Table.Cell>
      <Table.Cell className="text-sm text-muted-foreground">
        {formatApiDate(donor.lastDonationAt)}
      </Table.Cell>
      <Table.Cell>
        <Badge variant={donor.status ? "success" : "danger"}>
          {donor.status ? "Ativo" : "Inativo"}
        </Badge>
      </Table.Cell>
      <Table.Cell>
        <div className="flex items-center justify-center">
          {donor.activeNotification ? (
            <BellRing size={16} className="text-sidebar-accent-foreground" />
          ) : (
            <BellOff size={16} className="text-muted-foreground" />
          )}
        </div>
      </Table.Cell>
      {canViewFinancial && (
        <Table.Cell>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-foreground">
              {formatCurrency(String(donor.amount))}
            </span>
            <span className="text-xs text-muted-foreground">
              todo dia {donor.payDay}
            </span>
          </div>
        </Table.Cell>
      )}
      <Table.Cell>
        {(() => {
          const badge = PAYMENT_METHOD_BADGE[donor.paymentMethod];
          return (
            <Badge variant={badge?.variant ?? "neutral"}>
              {badge?.label ?? donor.paymentMethod}
            </Badge>
          );
        })()}
      </Table.Cell>
      <Table.Cell className="text-sm text-muted-foreground">
        {formatApiDate(donor.registeredAt)}
      </Table.Cell>
      <Table.Cell className="text-right">
        <ActionsPopover
          donor={donor}
          currentUrl={currentUrl}
          onEditRecurrence={() =>
            setDialog({ type: "updateRecurrence", donor })
          }
          onGenerateUpcoming={() =>
            setDialog({
              type: "generateUpcoming",
              subscriptionUuid: donor.subscriptionUuid,
            })
          }
          onGenerateBooklet={() =>
            setDialog({
              type: "generateBooklet",
              subscriptionUuid: donor.subscriptionUuid,
            })
          }
          onCancelRecurrence={() =>
            setDialog({
              type: "disableRecurrence",
              subscriptionUuid: donor.subscriptionUuid,
              name: donor.name,
            })
          }
          onEnableRecurrence={() =>
            setDialog({
              type: "enableRecurrence",
              subscriptionUuid: donor.subscriptionUuid,
              name: donor.name,
            })
          }
          onLinkAmbassador={() => setDialog({ type: "linkAmbassador", donor })}
        />
      </Table.Cell>
    </Table.Row>
  );
}

type RecurringDonorsTableProps = {
  donors: DonorsLoader["donors"];
  currentUrl: string;
  searchValue: string;
  setDialog: (state: DialogState) => void;
};

function RecurringDonorsTable({
  donors,
  currentUrl,
  searchValue,
  setDialog,
}: RecurringDonorsTableProps) {
  const { isPermissionGranted } = useCampaignLayout();
  const canViewFinancial = isPermissionGranted("VIEW_FINANCIAL_REPORTS");

  return (
    <>
      <Table.Root className="[&_th]:px-2 [&_td]:px-2">
        <Table.Header>
          <Table.Row>
            <Table.Head>Doador</Table.Head>
            <Table.Head>Contato</Table.Head>
            <Table.Head>Doações 12m</Table.Head>
            <Table.Head>Última doação</Table.Head>
            <Table.Head>Status</Table.Head>
            <Table.Head className="text-center">Notif.</Table.Head>
            {canViewFinancial && <Table.Head>Recorrência</Table.Head>}
            <Table.Head>Pagamento</Table.Head>
            <Table.Head>Cadastro</Table.Head>
            <Table.Head className="text-right">Ações</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {donors.data.map((donor) => (
            <RecurringDonorRow
              key={donor.subscriptionUuid}
              donor={donor}
              currentUrl={currentUrl}
              setDialog={setDialog}
            />
          ))}
          {!donors.data.length && (
            <Table.Empty
              icon={<Users />}
              title="Nenhum doador encontrado"
              description={
                searchValue
                  ? "Tente ajustar os termos da busca."
                  : "Ainda não há doadores nesta categoria."
              }
            />
          )}
        </Table.Body>
      </Table.Root>
      <Card.Footer className="flex-col items-center gap-3 sm:flex-row sm:justify-between">
        <TablePagination
          currentPage={donors.meta.page}
          totalPages={donors.meta.totalPages}
        />
      </Card.Footer>
    </>
  );
}

export { RecurringDonorsTable };
