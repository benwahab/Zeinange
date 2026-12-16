import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import { useSession } from "../../lib/session";
import { formatMoney, formatDateTime, statusLabel } from "../../lib/format";
import { ErrorPanel, NotificationPanel } from "../../components/data";
import { Button, Card, EmptyState, LoadingBlock, PageHeader, StatCard, StatusPill } from "../../components/ui";
import { Icon } from "../../components/icons";

interface Stats {
  scope: string;
  clients: number;
  beneficiaries: number;
  workers: number;
  verified_workers: number;
  requests_by_status: Record<string, number>;
  bookings_by_status: Record<string, number>;
  upcoming_bookings: { id: string; reference: string; status: string; scheduled_start_at: string; service_name: string; client_name: string }[];
  open_incidents: number;
  finance: { billed: number; collected: number };
}

export function AdminDashboardPage() {
  const { me, can } = useSession();
  const stats = useApi<Stats>(can("reports.read") ? "/admin/stats" : null);

  if (!can("reports.read")) {
    return (
      <EmptyState
        title="Indicateurs non disponibles"
        description="Votre rôle ne dispose pas de la permission reports.read."
      />
    );
  }
  if (stats.loading) return <LoadingBlock />;
  if (stats.error) return <ErrorPanel message={stats.error} />;

  const data = stats.data!;
  const pendingRequests = (data.requests_by_status.submitted ?? 0) + (data.requests_by_status.under_review ?? 0);
  const activeBookings =
    (data.bookings_by_status.pending ?? 0) +
    (data.bookings_by_status.confirmed ?? 0) +
    (data.bookings_by_status.assigned ?? 0) +
    (data.bookings_by_status.in_progress ?? 0);
  const outstanding = Math.max(0, data.finance.billed - data.finance.collected);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Périmètre : ${data.scope === "all" ? "national" : "agence"}`}
        title={`Bonjour ${me?.user.full_name.split(" ")[0] ?? ""}`}
        subtitle="Vue d'ensemble des demandes, prestations, intervenants et encaissements."
        actions={
          <>
            <Link to="/admin/demandes">
              <Button variant="secondary">Demandes</Button>
            </Link>
            <Link to="/admin/reservations">
              <Button>Planification</Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Demandes à instruire" value={pendingRequests} tone="teal" hint="Reçues ou en instruction" />
        <StatCard label="Prestations actives" value={activeBookings} tone="mint" />
        <StatCard
          label="Intervenants vérifiés"
          value={`${data.verified_workers}/${data.workers}`}
          tone="sand"
          hint="Profils vérifiés"
        />
        <StatCard label="Encaissé" value={formatMoney(data.finance.collected)} tone="mint" hint={`Facturé : ${formatMoney(data.finance.billed)}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Prochaines prestations</h2>
            <Link to="/admin/reservations" className="text-xs font-semibold text-teal-700">
              Tout voir
            </Link>
          </div>
          {data.upcoming_bookings.length === 0 ? (
            <EmptyState title="Aucune prestation planifiée" description="Les réservations confirmées apparaissent ici." />
          ) : (
            <ul className="mt-4 divide-y divide-ink-900/5">
              {data.upcoming_bookings.map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="text-sm font-medium">{booking.service_name}</p>
                    <p className="text-xs text-ink-500">
                      {booking.client_name} · {formatDateTime(booking.scheduled_start_at)}
                    </p>
                  </div>
                  <StatusPill status={booking.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">À traiter</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex items-center justify-between rounded-2xl bg-aqua-50 px-4 py-3">
                <span className="inline-flex items-center gap-2 text-ink-700">
                  <Icon name="alert" size={16} /> Incidents ouverts
                </span>
                <span className="font-bold">{data.open_incidents}</span>
              </li>
              <li className="flex items-center justify-between rounded-2xl bg-aqua-50 px-4 py-3">
                <span className="inline-flex items-center gap-2 text-ink-700">
                  <Icon name="wallet" size={16} /> Reste à encaisser
                </span>
                <span className="font-bold">{formatMoney(outstanding)}</span>
              </li>
              <li className="flex items-center justify-between rounded-2xl bg-aqua-50 px-4 py-3">
                <span className="inline-flex items-center gap-2 text-ink-700">
                  <Icon name="users" size={16} /> Clients & proches
                </span>
                <span className="font-bold">
                  {data.clients} / {data.beneficiaries}
                </span>
              </li>
            </ul>
          </Card>
          <NotificationPanel />
        </div>
      </div>

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Répartition des demandes</h2>
        {Object.keys(data.requests_by_status).length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">Aucune demande enregistrée.</p>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-2">
            {Object.entries(data.requests_by_status).map(([status, count]) => (
              <li key={status} className="rounded-2xl bg-white px-4 py-2 text-sm shadow-sm">
                <span className="text-ink-500">{statusLabel(status)}</span>{" "}
                <span className="font-semibold">{count}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
