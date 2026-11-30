import {
  Eye,
  ExternalLink,
  FileText,
  Mail,
  MoreHorizontal,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useLoaderData, useParams } from "react-router";
import { PaymentDetailDialog } from "../paymentDetailDialog";
import { SendReminderNotificationDialog } from "../sendReminderNotificationDialog";
import { useFilter } from "~/client/hooks/useFilter";
import { FilterDrawer } from "../filterDrawer";
import { Avatar, AvatarFallback } from "~/client/components/ui/avatar";
import { Badge } from "~/client/components/ui/badge";
import { Button } from "~/client/components/ui/button";
import { Input } from "~/client/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/client/components/ui/dropdown-menu";
import { Card } from "~/client/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/client/components/ui/popover";
import { Table } from "~/client/components/ui/table";
import { TablePagination } from "~/client/components/ui/table-pagination";
import { WhatsAppIcon } from "~/client/components/ui/whatsapp-icon";
import type { DonationsLoader } from "~/client/types/paymentStatementsLoader";

type BadgeVariant =
  | "success"
  | "danger"
  | "warning"
  | "info"
  | "neutral"
  | "violet"
  | "emerald"
  | "navy"
  | "amber";

const STATUS_BADGE: Record<string, BadgeVariant> = {
  "Disponível para saque": "emerald",
  "Pagamento confirmado": "emerald",
  Recebido: "emerald",
  "Aguardando pagamento": "amber",
  Estornado: "neutral",
  Cancelado: "danger",
  Vencido: "danger",
  "Falha no pagamento": "danger",
  Excluído: "danger",
  Processando: "info",
};

const ORIGIN_BADGE: Record<string, BadgeVariant> = {
  Recorrente: "violet",
  Pontual: "navy",
};

const PAYMENT_TYPE_BADGE: Record<string, BadgeVariant> = {
  Pix: "emerald",
  "Pix automático": "emerald",
  Boleto: "amber",
  "Cartão de crédito": "navy",
};

// Always uses first and last word — e.g. "João Paulo Silva" → "JS"
function getInitials(name: string): string {
  const words = name.split(" ").filter(Boolean);
  const parts = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return parts.map((w) => w[0].toUpperCase()).join("");
}

const NO_RECEIPT_STATUSES = new Set([
  "failed",
  "overdue",
  "created",
  "awaiting_payment",
]);

// "Enviar Lembrete" só faz sentido para pagamentos vencidos ou aguardando pagamento
const REMINDER_ENABLED_STATUSES = new Set([
  "overdue",
  "created",
  "awaiting_payment",
]);

const RECEIPT_ENABLED_CAMPAIGN_ID = "019b9d99-5b22-7889-8541-537ffb1fc153";

type ActionsPopoverProps = {
  onViewDetails: () => void;
  onSendReminder: () => void;
  paymentLink: string;
  receiptUrl: string | null;
  canSendReminder: boolean;
};

function ActionsPopover({
  onViewDetails,
  onSendReminder,
  paymentLink,
  receiptUrl,
  canSendReminder,
}: ActionsPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground"
        >
          <MoreHorizontal size={18} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-48 p-1.5" align="end" sideOffset={4}>
        <Button
          variant="ghost"
          className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
          onClick={onViewDetails}
        >
          <Eye size={16} />
          Ver detalhes
        </Button>
        <Button
          variant="ghost"
          className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
          asChild
        >
          <a href={paymentLink} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} />
            Acessar fatura
          </a>
        </Button>
        {receiptUrl && (
          <Button
            variant="ghost"
            className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
            asChild
          >
            <a href={receiptUrl} target="_blank" rel="noopener noreferrer">
              <Receipt size={16} />
              Emitir recibo
            </a>
          </Button>
        )}
        {canSendReminder && (
          <>
            <div className="my-1 h-px bg-muted" />
            <Button
              variant="ghost"
              className="h-auto w-full justify-start gap-5 rounded-lg px-2.5 py-2 text-sm font-normal text-muted-foreground hover:bg-muted"
              onClick={onSendReminder}
            >
              <WhatsAppIcon size={16} />
              Enviar Lembrete
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

type PaymentsTableProps = {
  filterDrawerOpen: boolean;
  onFilterDrawerOpenChange: (open: boolean) => void;
};

function PaymentsTable({
  filterDrawerOpen,
  onFilterDrawerOpenChange,
}: PaymentsTableProps) {
  const { campaignId } = useParams<{ campaignId: string }>();
  const { payments, donors, campaigns, canViewFinancial } = useLoaderData<DonationsLoader>();
  const [selectedPayment, setSelectedPayment] = useState<
    DonationsLoader["payments"]["data"][number] | null
  >(null);
  const { handleChangeTimeoutFilter, getParam } = useFilter("payments");

  const closeDialog = useCallback(() => setSelectedPayment(null), []);
  const [selectedReminderPayment, setSelectedReminderPayment] = useState<
    DonationsLoader["payments"]["data"][number] | null
  >(null);
  const closeReminderDialog = useCallback(
    () => setSelectedReminderPayment(null),
    [],
  );

  const { data, meta } = payments;

  return (
    <>
      <Card.Root className="gap-4 p-6">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="lg:flex-1">
            <Input
              leftIcon={Search}
              placeholder="Buscar por nome, e-mail ou CPF/CNPJ..."
              className="h-11 rounded-xl border-transparent bg-background"
              defaultValue={getParam("search") || ""}
              onChange={(e) => {
                const value = e.target.value.replace(/[.\-/]/g, "");
                handleChangeTimeoutFilter("search", value);
              }}
            />
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Button
              variant="outline"
              className="h-11 min-h-0 w-full gap-2 px-4 text-sm sm:w-auto"
              onClick={() => onFilterDrawerOpenChange(true)}
            >
              <SlidersHorizontal size={16} />
              Filtros
            </Button>
            <FilterDrawer
              donors={donors.data}
              campaigns={campaigns}
              open={filterDrawerOpen}
              onOpenChange={onFilterDrawerOpenChange}
            />
            {campaignId && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button className="h-11 min-h-0 w-full gap-2 px-4 text-sm sm:w-auto">
                    <Plus size={16} />
                    Adicionar
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to={`/campaign/${campaignId}/create-recurrence`}>
                      <RefreshCw size={16} className="text-foreground" />
                      Criar recorrência
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link
                      to={`/campaign/${campaignId}/create-one-time-payment`}
                    >
                      <Zap size={16} className="text-foreground" />
                      Criar pagamento avulso
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Doador</Table.Head>
              {!campaignId && <Table.Head>Campanha</Table.Head>}
              <Table.Head>Tipo</Table.Head>
              {canViewFinancial && <Table.Head>Valor</Table.Head>}
              <Table.Head>Status</Table.Head>
              <Table.Head className="text-center">Notificado por</Table.Head>
              <Table.Head>Método</Table.Head>
              <Table.Head>Vencimento</Table.Head>
              <Table.Head>Pagamento</Table.Head>
              <Table.Head className="text-right">Ações</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.map((payment) => (
              <Table.Row key={payment.id}>
                <Table.Cell>
                  <div className="flex items-center gap-3.5">
                    <Avatar size="lg">
                      <AvatarFallback className="bg-sidebar-accent-foreground/10 text-xs font-bold text-sidebar-accent-foreground">
                        {getInitials(payment.customerName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                      <span className="text-sm text-foreground">
                        {payment.customerName}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {payment.customerDocument ?? "—"}
                      </span>
                    </div>
                  </div>
                </Table.Cell>
                {!campaignId && (
                  <Table.Cell className="text-sm text-muted-foreground">
                    {payment.campaignName ?? "—"}
                  </Table.Cell>
                )}
                <Table.Cell>
                  <Badge variant={ORIGIN_BADGE[payment.origin] ?? "neutral"}>
                    {payment.origin === "Recorrente" && (
                      <RefreshCw size={11} data-icon="inline-start" />
                    )}
                    {payment.origin}
                  </Badge>
                </Table.Cell>
                {canViewFinancial && (
                  <Table.Cell className="text-secondary-foreground font-semibold">
                    {payment.amount}
                  </Table.Cell>
                )}
                <Table.Cell>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={STATUS_BADGE[payment.status] ?? "neutral"}>
                      {payment.status}
                    </Badge>
                    {payment.alertMessage && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 min-h-0 shrink-0 text-destructive hover:bg-destructive/15 hover:text-destructive"
                        onClick={() => setSelectedPayment(payment)}
                      >
                        <TriangleAlert size={17} />
                      </Button>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex items-center justify-center gap-2">
                    <Mail
                      size={18}
                      className={
                        payment.notifiedByEmail
                          ? "text-blue-500"
                          : "text-muted-foreground/30"
                      }
                    />
                    <WhatsAppIcon
                      size={18}
                      className={
                        payment.notifiedByWhatsApp
                          ? "text-[rgb(var(--spotlight-success))]"
                          : "text-muted-foreground/30"
                      }
                    />
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Badge
                    variant={
                      PAYMENT_TYPE_BADGE[payment.paymentType] ?? "neutral"
                    }
                  >
                    {payment.paymentType}
                  </Badge>
                </Table.Cell>
                <Table.Cell className="text-sm text-muted-foreground">
                  {payment.dueDate}
                </Table.Cell>
                <Table.Cell className="text-sm text-muted-foreground">
                  {payment.paidDate ?? "—"}
                </Table.Cell>
                <Table.Cell className="text-right">
                  <ActionsPopover
                    onViewDetails={() => setSelectedPayment(payment)}
                    onSendReminder={() => setSelectedReminderPayment(payment)}
                    paymentLink={payment.paymentLink}
                    receiptUrl={
                      campaignId === RECEIPT_ENABLED_CAMPAIGN_ID &&
                      !NO_RECEIPT_STATUSES.has(payment.rawStatus)
                        ? `/campaign/${campaignId}/api/donation-receipt?paymentId=${payment.id}`
                        : null
                    }
                    canSendReminder={REMINDER_ENABLED_STATUSES.has(
                      payment.rawStatus,
                    )}
                  />
                </Table.Cell>
              </Table.Row>
            ))}
            {!data.length && <Table.Empty />}
          </Table.Body>
        </Table.Root>

        <Card.Footer className="flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <TablePagination
            currentPage={meta.page}
            totalPages={meta.totalPages}
          />
        </Card.Footer>
      </Card.Root>

      <PaymentDetailDialog payment={selectedPayment} onClose={closeDialog} />
      <SendReminderNotificationDialog
        payment={selectedReminderPayment}
        onClose={closeReminderDialog}
      />
    </>
  );
}

export { PaymentsTable };
