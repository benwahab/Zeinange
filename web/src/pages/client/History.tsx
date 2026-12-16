import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import { formatDateTime, formatMoney, statusLabel } from "../../lib/format";
import { isClosedRequest } from "../../lib/requestStatus";
import type { BookingRow, Invoice, Paged, RequestRow } from "../../lib/types";
import { ErrorPanel } from "../../components/data";
import { Button, Card, EmptyState, LoadingBlock, PageHeader, StatusPill } from "../../components/ui";
import { Icon } from "../../components/icons";

const CLOSED_BOOKINGS = new Set(["completed", "cancelled", "no_show"]);
const PAID_INVOICES = new Set(["paid", "void"]);

export function ClientHistoryPage() {
  const requests = useApi<Paged<RequestRow>>("/requests?pageSize=100");
  const bookings = useApi<Paged<BookingRow>>("/bookings?pageSize=100");
  const invoices = useApi<Paged<Invoice>>("/invoices?pageSize=100");

  const closedRequests = (requests.data?.items ?? []).filter((item) =>
    isClosedRequest(item.status),
  );
  const pastBookings = (bookings.data?.items ?? []).filter((item) =>
    CLOSED_BOOKINGS.has(item.status),
  );
  const settledInvoices = (invoices.data?.items ?? []).filter((item) =>
    PAID_INVOICES.has(item.status),
  );

  const loading = requests.loading || bookings.loading || invoices.loading;
  const error = requests.error ?? bookings.error ?? invoices.error;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mon historique"
        subtitle="Retrouvez vos demandes closes, vos prestations terminées ou annulées et vos factures réglées."
        actions={
          <Link to="/demande">
            <Button>
              <Icon name="plus" size={16} /> Nouvelle demande
            </Button>
          </Link>
        }
      />

      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorPanel message={error} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Demandes closes</h2>
            {closedRequests.length === 0 ? (
              <EmptyState
                title="Aucune demande close"
                description="Les demandes refusées ou annulées apparaîtront ici."
              />
            ) : (
              <ul className="mt-3 divide-y divide-ink-900/5">
                {closedRequests.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-900">{request.service_name}</p>
                      <p className="text-xs text-ink-500">
                        {request.reference} · {formatDateTime(request.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-ink-500">{statusLabel(request.status)}</span>
                      <StatusPill status={request.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">
              Prestations terminées ou annulées
            </h2>
            {pastBookings.length === 0 ? (
              <EmptyState
                title="Aucune prestation passée"
                description="Les prestations terminées, annulées ou non honorées apparaîtront ici."
              />
            ) : (
              <ul className="mt-3 divide-y divide-ink-900/5">
                {pastBookings.map((booking) => (
                  <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-900">{booking.service_name}</p>
                      <p className="text-xs text-ink-500">
                        {booking.reference} · {formatDateTime(booking.scheduled_start_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-ink-500">{statusLabel(booking.status)}</span>
                      <StatusPill status={booking.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="lg:col-span-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Factures réglées</h2>
            {settledInvoices.length === 0 ? (
              <EmptyState
                title="Aucune facture réglée"
                description="Vos factures réglées et annulées apparaîtront ici, avec leur montant."
              />
            ) : (
              <ul className="mt-3 divide-y divide-ink-900/5">
                {settledInvoices.map((invoice) => (
                  <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-900">{invoice.reference}</p>
                      <p className="text-xs text-ink-500">
                        Émise le {formatDateTime(invoice.issued_at ?? invoice.created_at)}
                        {invoice.due_at ? ` · échéance ${formatDateTime(invoice.due_at)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-ink-900">
                        {formatMoney(invoice.total, invoice.currency)}
                      </span>
                      <StatusPill status={invoice.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
