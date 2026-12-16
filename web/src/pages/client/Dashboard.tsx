import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import { useSession } from "../../lib/session";
import { formatDate, formatDateTime, formatMoney, statusLabel } from "../../lib/format";
import { requestNextStep } from "../../lib/requestStatus";
import type { BookingRow, Invoice, RequestRow } from "../../lib/types";
import { NotificationPanel } from "../../components/data";
import { Button, Card, EmptyState, LoadingBlock, PageHeader, StatCard, StatusPill } from "../../components/ui";
import { Icon } from "../../components/icons";

interface ClientAlert {
  key: string;
  type: string;
  title: string;
  body: string;
  due_at: string | null;
}

interface Overview {
  role: string;
  counts: Record<string, number>;
  upcoming: BookingRow[];
  recent_requests: RequestRow[];
  alerts: ClientAlert[];
  due_invoices: Invoice[];
}

export default function ClientDashboard() {
  const { me } = useSession();
  const overview = useApi<Overview>("/me/overview");

  if (overview.loading) return <LoadingBlock />;
  if (overview.error) {
    return <Card><p className="text-sm text-rose-700">{overview.error}</p></Card>;
  }

  const counts = overview.data?.counts ?? {};
  const upcoming = overview.data?.upcoming ?? [];
  const requests: RequestRow[] = overview.data?.recent_requests ?? [];
  const alerts = overview.data?.alerts ?? [];
  const dueInvoices = overview.data?.due_invoices ?? [];
  const attention = alerts.length + dueInvoices.length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Espace client"
        title={`Bonjour ${me?.user.full_name.split(" ")[0] ?? ""}`}
        subtitle="Retrouvez vos demandes, vos prestations planifiées et vos factures."
        actions={
          <Link to="/demande">
            <Button>
              <Icon name="plus" size={16} /> Nouvelle demande
            </Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Demandes en cours" value={counts.open_requests ?? 0} tone="teal" />
        <StatCard label="Prestations à venir" value={counts.upcoming_bookings ?? 0} tone="mint" />
        <StatCard label="Prestations terminées" value={counts.completed_bookings ?? 0} tone="sand" />
        <StatCard
          label="Solde à régler"
          value={formatMoney(counts.outstanding_amount ?? 0)}
          tone={(counts.outstanding_amount ?? 0) > 0 ? "rose" : "mint"}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">
            Alertes et échéances
          </h2>
          <Link to="/espace/factures" className="text-xs font-semibold text-teal-700">
            Mes factures
          </Link>
        </div>

        {attention === 0 ? (
          <p className="mt-3 text-sm text-ink-500">
            Aucune échéance en cours. Les rappels de prestation et les échéances de facture apparaîtront ici.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.key}
                className="flex items-start gap-3 rounded-2xl bg-aqua-50 px-4 py-3 text-sm text-teal-900"
              >
                <Icon name="bell" size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">{alert.title}</p>
                  <p className="text-xs leading-relaxed">{alert.body}</p>
                </div>
              </div>
            ))}

            {dueInvoices.map((invoice) => {
              const remaining = Math.max(0, invoice.total - invoice.amount_paid);
              const overdue = !!invoice.due_at && new Date(invoice.due_at) < new Date();
              return (
                <div
                  key={invoice.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm ${
                    overdue ? "bg-rose-50 text-rose-900" : "bg-amber-50 text-amber-900"
                  }`}
                >
                  <div>
                    <p className="font-semibold">
                      Facture {invoice.reference}
                      {overdue ? " — échue" : ""}
                    </p>
                    <p className="text-xs">
                      {formatMoney(remaining, invoice.currency)} à régler
                      {invoice.due_at ? ` · échéance ${formatDate(invoice.due_at)}` : ""}
                      {invoice.recurrence ? ` · ${invoice.recurrence}` : ""}
                    </p>
                  </div>
                  <Link to="/espace/factures" className="text-xs font-semibold underline">
                    Voir
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Prochaines prestations</h2>
            <Link to="/espace/reservations" className="text-xs font-semibold text-teal-700">
              Tout voir
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState
              title="Aucune prestation planifiée"
              description="Dès qu'une réservation est confirmée, elle apparaît ici avec les horaires et l'intervenant affecté."
              action={
                <Link to="/services">
                  <Button variant="secondary">Découvrir les prestations</Button>
                </Link>
              }
            />
          ) : (
            <ul className="mt-4 space-y-3">
              {upcoming.map((booking) => (
                <li key={booking.id} className="rounded-2xl bg-white/70 p-4 ring-1 ring-ink-900/5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-ink-900">{booking.service_name}</p>
                      <p className="text-xs text-ink-500">{formatDateTime(booking.scheduled_start_at)}</p>
                    </div>
                    <StatusPill status={booking.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1">
                      <Icon name="pin" size={14} /> {booking.locality_name ?? "Localité à confirmer"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Icon name="users" size={14} />
                      {booking.workers_count ?? 0} intervenant{(booking.workers_count ?? 0) > 1 ? "s" : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <NotificationPanel />
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Dernières demandes</h2>
          <Link to="/espace/demandes" className="text-xs font-semibold text-teal-700">
            Tout voir
          </Link>
        </div>
        {requests.length === 0 ? (
          <p className="mt-4 text-sm text-ink-500">Aucune demande enregistrée pour le moment.</p>
        ) : (
          <ul className="mt-4 divide-y divide-ink-900/5">
            {requests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-sm font-medium text-ink-900">{request.service_name}</p>
                  <p className="text-xs text-ink-500">
                    {request.reference} · {formatDateTime(request.created_at)}
                  </p>
                  <p className="mt-1 text-xs text-ink-600">{requestNextStep(request.status)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-ink-500">{statusLabel(request.status)}</span>
                  <StatusPill status={request.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
