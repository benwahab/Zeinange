import { useState } from "react";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { formatDate, formatDateTime, formatMoney, statusLabel } from "../../lib/format";
import type { BookingRow, Paged, RequestRow } from "../../lib/types";
import { ErrorPanel, Pagination } from "../../components/data";
import {
  Alert,
  Button,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from "../../components/ui";
import { Icon } from "../../components/icons";

// ------------------------------------------------------------------ demandes

const REQUEST_STATUSES = [
  "submitted",
  "under_review",
  "quoted",
  "accepted",
  "converted",
  "rejected",
  "cancelled",
];

interface RequestDetail {
  request: RequestRow & {
    details: string | null;
    contact_email: string | null;
    address_line: string | null;
    beneficiary_name: string | null;
    client_id: string | null;
  };
  quotes: { id: string; reference: string; status: string; total: number; currency: string; valid_until: string | null }[];
}

export function AdminRequestsPage() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const requests = useApi<Paged<RequestRow>>(
    `/requests?page=${page}${status ? `&status=${status}` : ""}${search ? `&search=${encodeURIComponent(search)}` : ""}`,
    [page, status, search],
  );
  const detail = useApi<RequestDetail>(selected ? `/requests/${selected}` : null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Demandes"
        subtitle="Instruisez les demandes reçues : qualification, devis, acceptation, conversion en réservation."
      />

      <div className="flex flex-wrap gap-2">
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Rechercher (référence, nom, téléphone)"
          className="max-w-sm"
        />
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="max-w-56"
        >
          <option value="">Tous les statuts</option>
          {REQUEST_STATUSES.map((value) => (
            <option key={value} value={value}>
              {statusLabel(value)}
            </option>
          ))}
        </Select>
      </div>

      {requests.loading ? (
        <LoadingBlock />
      ) : requests.error ? (
        <ErrorPanel message={requests.error} />
      ) : (requests.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucune demande" description="Les nouvelles demandes apparaîtront ici." />
      ) : (
        <>
          <ul className="grid gap-3 lg:grid-cols-2">
            {requests.data!.items.map((request) => (
              <li key={request.id}>
                <button
                  type="button"
                  onClick={() => setSelected(request.id)}
                  className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{request.service_name}</p>
                      <p className="text-xs text-ink-500">
                        {request.reference} · {formatDateTime(request.created_at)}
                      </p>
                    </div>
                    <StatusPill status={request.status} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-1 text-xs text-ink-600">
                    <div>
                      <dt className="text-ink-400">Contact</dt>
                      <dd>{request.contact_name}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-400">Téléphone</dt>
                      <dd>{request.contact_phone}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-400">Localité</dt>
                      <dd>{request.locality_name ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-400">Bénéficiaire</dt>
                      <dd>{request.beneficiary_name ?? "—"}</dd>
                    </div>
                  </dl>
                </button>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            total={requests.data?.total ?? 0}
            pageSize={requests.data?.pageSize ?? 20}
            onChange={setPage}
          />
        </>
      )}

      <RequestModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        detail={detail.data}
        loading={detail.loading}
        onRefresh={() => {
          detail.reload();
          requests.reload();
        }}
      />
    </div>
  );
}

function RequestModal({
  open,
  onClose,
  detail,
  loading,
  onRefresh,
}: {
  open: boolean;
  onClose: () => void;
  detail: RequestDetail | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [quoteForm, setQuoteForm] = useState({ label: "", quantity: "1", unit_price: "", valid_until: "" });
  const [items, setItems] = useState<{ label: string; quantity: number; unit_price: number }[]>([]);
  const [schedule, setSchedule] = useState({ scheduled_start_at: "", scheduled_end_at: "", price_amount: "" });

  const run = async (key: string, callback: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await callback();
      toast.show(success);
      onRefresh();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setBusy(null);
    }
  };

  if (!open) return null;
  const request = detail?.request;
  const quote = detail?.quotes[0];

  return (
    <Modal open={open} onClose={onClose} title="Instruction de la demande">
      {loading || !detail || !request ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-base font-semibold">{request.service_name}</p>
              <p className="text-xs text-ink-500">
                {request.reference} · {formatDateTime(request.created_at)}
              </p>
            </div>
            <StatusPill status={request.status} />
          </div>

          <dl className="grid gap-2 rounded-2xl bg-aqua-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-500">Contact</dt>
              <dd className="font-medium">
                {request.contact_name} · {request.contact_phone}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">E-mail</dt>
              <dd className="font-medium">{request.contact_email ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Bénéficiaire</dt>
              <dd className="font-medium">{request.beneficiary_name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Localité</dt>
              <dd className="font-medium">{request.locality_name ?? "—"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-ink-500">Adresse</dt>
              <dd className="font-medium">{request.address_line ?? "Non communiquée"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-ink-500">Besoin exprimé</dt>
              <dd className="whitespace-pre-line font-medium">{request.details ?? "—"}</dd>
            </div>
          </dl>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
            <p className="text-sm font-semibold">Statut de la demande</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {REQUEST_STATUSES.filter((value) => value !== "quoted" && value !== "converted").map((value) => (
                <Button
                  key={value}
                  size="sm"
                  variant={request.status === value ? "primary" : "secondary"}
                  loading={busy === `status-${value}`}
                  onClick={() =>
                    run(`status-${value}`, () => api.patch(`/requests/${request.id}/status`, { status: value }), `Statut : ${statusLabel(value)}`)
                  }
                >
                  {statusLabel(value)}
                </Button>
              ))}
            </div>
          </div>

          {!request.client_id ? (
            <div className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-500/20">
              <p className="text-sm font-semibold text-amber-900">Qualification du dossier</p>
              <p className="mt-1 text-xs text-amber-800">
                Cette demande n'est pas encore rattachée à un dossier client. Créez le dossier à partir des
                coordonnées du demandeur pour pouvoir établir un devis et planifier une prestation.
              </p>
              <Button
                size="sm"
                className="mt-3"
                loading={busy === "qualify"}
                onClick={() =>
                  run("qualify", () => api.post(`/requests/${request.id}/qualify`, {}), "Dossier client créé et demande rattachée.")
                }
              >
                Créer le dossier client
              </Button>
            </div>
          ) : null}

          <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
            <p className="text-sm font-semibold">Devis</p>
            {quote ? (
              <div className="mt-2 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{quote.reference}</span>
                  <StatusPill status={quote.status} />
                </div>
                <p className="text-xs text-ink-500">
                  Total : {formatMoney(quote.total, quote.currency)}
                  {quote.valid_until ? ` · valable jusqu'au ${formatDate(quote.valid_until)}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {["sent", "accepted", "rejected"].map((value) => (
                    <Button
                      key={value}
                      size="sm"
                      variant="secondary"
                      loading={busy === `quote-${value}`}
                      onClick={() =>
                        run(`quote-${value}`, () => api.patch(`/quotes/${quote.id}`, { status: value }), `Devis ${statusLabel(value).toLowerCase()}.`)
                      }
                    >
                      Marquer {statusLabel(value).toLowerCase()}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <ul className="space-y-2 text-sm">
                  {items.map((item, index) => (
                    <li key={`${item.label}-${index}`} className="flex items-center justify-between rounded-xl bg-aqua-50 px-3 py-2">
                      <span>
                        {item.label} × {item.quantity}
                      </span>
                      <span className="flex items-center gap-3">
                        {formatMoney(item.quantity * item.unit_price)}
                        <button
                          type="button"
                          onClick={() => setItems(items.filter((_, position) => position !== index))}
                          className="text-xs text-rose-600"
                        >
                          Retirer
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="grid gap-2 sm:grid-cols-[1fr_80px_120px]">
                  <Input
                    placeholder="Libellé de la ligne"
                    value={quoteForm.label}
                    onChange={(event) => setQuoteForm({ ...quoteForm, label: event.target.value })}
                  />
                  <Input
                    type="number"
                    min={1}
                    value={quoteForm.quantity}
                    onChange={(event) => setQuoteForm({ ...quoteForm, quantity: event.target.value })}
                  />
                  <Input
                    type="number"
                    min={0}
                    placeholder="Prix unitaire"
                    value={quoteForm.unit_price}
                    onChange={(event) => setQuoteForm({ ...quoteForm, unit_price: event.target.value })}
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!quoteForm.label || !quoteForm.unit_price}
                  onClick={() => {
                    setItems([
                      ...items,
                      {
                        label: quoteForm.label,
                        quantity: Number(quoteForm.quantity) || 1,
                        unit_price: Number(quoteForm.unit_price) || 0,
                      },
                    ]);
                    setQuoteForm({ label: "", quantity: "1", unit_price: "", valid_until: quoteForm.valid_until });
                  }}
                >
                  Ajouter la ligne
                </Button>
                <Field label="Valable jusqu'au">
                  <Input
                    type="date"
                    value={quoteForm.valid_until}
                    onChange={(event) => setQuoteForm({ ...quoteForm, valid_until: event.target.value })}
                  />
                </Field>
                <Button
                  disabled={items.length === 0 || !request.client_id}
                  loading={busy === "quote"}
                  onClick={() =>
                    run(
                      "quote",
                      () =>
                        api.post("/quotes", {
                          client_id: request.client_id,
                          service_request_id: request.id,
                          valid_until: quoteForm.valid_until || undefined,
                          items,
                        }),
                      "Devis créé.",
                    )
                  }
                >
                  Créer le devis
                </Button>
                {!request.client_id ? (
                  <Alert tone="warning">
                    Cette demande n'est pas encore rattachée à un dossier client. Créez le client puis rattachez la
                    demande avant d'établir un devis.
                  </Alert>
                ) : null}
              </div>
            )}
          </div>

          {quote?.status === "accepted" ? (
            <div className="rounded-2xl bg-mint-50 p-4">
              <p className="text-sm font-semibold text-teal-900">Convertir en réservation</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Début planifié" required>
                  <Input
                    type="datetime-local"
                    value={schedule.scheduled_start_at}
                    onChange={(event) => setSchedule({ ...schedule, scheduled_start_at: event.target.value })}
                  />
                </Field>
                <Field label="Fin planifiée">
                  <Input
                    type="datetime-local"
                    value={schedule.scheduled_end_at}
                    onChange={(event) => setSchedule({ ...schedule, scheduled_end_at: event.target.value })}
                  />
                </Field>
                <Field label="Montant convenu (XOF)">
                  <Input
                    type="number"
                    min={0}
                    value={schedule.price_amount}
                    onChange={(event) => setSchedule({ ...schedule, price_amount: event.target.value })}
                  />
                </Field>
              </div>
              <Button
                className="mt-3"
                disabled={!schedule.scheduled_start_at}
                loading={busy === "convert"}
                onClick={() =>
                  run(
                    "convert",
                    () =>
                      api.post(`/requests/${request.id}/convert`, {
                        scheduled_start_at: new Date(schedule.scheduled_start_at).toISOString(),
                        scheduled_end_at: schedule.scheduled_end_at
                          ? new Date(schedule.scheduled_end_at).toISOString()
                          : undefined,
                        price_amount: schedule.price_amount ? Number(schedule.price_amount) : undefined,
                      }),
                    "Réservation créée.",
                  )
                }
              >
                Créer la réservation
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ réservations

const BOOKING_STATUSES = ["pending", "confirmed", "assigned", "in_progress", "completed", "cancelled", "no_show"];

interface BookingDetail {
  booking: {
    id: string;
    reference: string;
    status: string;
    scheduled_start_at: string;
    scheduled_end_at: string | null;
    price_amount: number | null;
    currency: string;
    notes: string | null;
    service_name: string;
    client_name: string;
    client_id: string;
    service_id: string;
  };
  assignments: { id: string; worker_user_id: string; worker_name: string; status: string }[];
  intervention: { id: string; status: string; check_in_at: string | null; check_out_at: string | null } | null;
  reports: { id: string; summary: string; created_at: string; author_name: string }[];
  incidents: { id: string; severity: string; description: string; status: string }[];
  documents: { id: string; file_name: string }[];
}

interface Candidate {
  id: string;
  full_name: string;
  worker_kind: string;
  verification_status: string;
  skills: string | null;
  service_areas: string | null;
  active_assignments: number;
}

export function AdminBookingsPage() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const bookings = useApi<Paged<BookingRow>>(
    `/bookings?page=${page}${status ? `&status=${status}` : ""}`,
    [page, status],
  );
  const detail = useApi<BookingDetail>(selected ? `/bookings/${selected}` : null);
  const candidates = useApi<{ items: Candidate[] }>(
    selected && detail.data && ["pending", "confirmed", "assigned"].includes(detail.data.booking.status)
      ? `/bookings/${selected}/candidates`
      : null,
    [selected, detail.data?.booking.status],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Planification et réservations"
        subtitle="Affectez les intervenants, suivez les interventions et clôturez les prestations."
      />

      <div className="flex flex-wrap gap-2">
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="max-w-56"
        >
          <option value="">Tous les statuts</option>
          {BOOKING_STATUSES.map((value) => (
            <option key={value} value={value}>
              {statusLabel(value)}
            </option>
          ))}
        </Select>
      </div>

      {bookings.loading ? (
        <LoadingBlock />
      ) : bookings.error ? (
        <ErrorPanel message={bookings.error} />
      ) : (bookings.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucune réservation" description="Les réservations converties depuis les devis apparaissent ici." />
      ) : (
        <>
          <ul className="grid gap-3 lg:grid-cols-2">
            {bookings.data!.items.map((booking) => (
              <li key={booking.id}>
                <button
                  type="button"
                  onClick={() => setSelected(booking.id)}
                  className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{booking.service_name}</p>
                      <p className="text-xs text-ink-500">
                        {booking.reference} · {booking.client_name}
                      </p>
                    </div>
                    <StatusPill status={booking.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600">
                    <span>{formatDateTime(booking.scheduled_start_at)}</span>
                    <span>{booking.workers_count ?? 0} intervenant(s)</span>
                    <span>{formatMoney(booking.price_amount, booking.currency)}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            total={bookings.data?.total ?? 0}
            pageSize={bookings.data?.pageSize ?? 20}
            onChange={setPage}
          />
        </>
      )}

      <BookingModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        detail={detail.data}
        loading={detail.loading}
        candidates={candidates.data?.items ?? []}
        onRefresh={() => {
          detail.reload();
          candidates.reload();
          bookings.reload();
        }}
      />
    </div>
  );
}

function BookingModal({
  open,
  onClose,
  detail,
  loading,
  candidates,
  onRefresh,
}: {
  open: boolean;
  onClose: () => void;
  detail: BookingDetail | null;
  loading: boolean;
  candidates: Candidate[];
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [workerId, setWorkerId] = useState("");
  const [cancelReason, setCancelReason] = useState("");

  const run = async (key: string, callback: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await callback();
      toast.show(success);
      onRefresh();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setBusy(null);
    }
  };

  if (!open) return null;
  if (loading || !detail) {
    return (
      <Modal open={open} onClose={onClose} title="Réservation">
        <LoadingBlock />
      </Modal>
    );
  }

  const booking = detail.booking;
  const canAssign = ["pending", "confirmed", "assigned"].includes(booking.status);

  return (
    <Modal open={open} onClose={onClose} title="Réservation">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-semibold">{booking.service_name}</p>
            <p className="text-xs text-ink-500">
              {booking.reference} · {booking.client_name}
            </p>
          </div>
          <StatusPill status={booking.status} />
        </div>

        <dl className="grid gap-2 rounded-2xl bg-aqua-50 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-500">Début</dt>
            <dd className="font-medium">{formatDateTime(booking.scheduled_start_at)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Fin</dt>
            <dd className="font-medium">
              {booking.scheduled_end_at ? formatDateTime(booking.scheduled_end_at) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Montant</dt>
            <dd className="font-medium">{formatMoney(booking.price_amount, booking.currency)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Intervention</dt>
            <dd className="font-medium">{detail.intervention ? statusLabel(detail.intervention.status) : "Non créée"}</dd>
          </div>
        </dl>

        <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
          <p className="text-sm font-semibold">Affectations</p>
          {detail.assignments.length === 0 ? (
            <p className="mt-1 text-xs text-ink-500">Aucun intervenant affecté.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {detail.assignments.map((assignment) => (
                <li key={assignment.id} className="flex items-center justify-between rounded-xl bg-aqua-50 px-3 py-2">
                  <span>{assignment.worker_name}</span>
                  <StatusPill status={assignment.status} />
                </li>
              ))}
            </ul>
          )}

          {canAssign ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                Intervenants disponibles ({candidates.length})
              </p>
              {candidates.length === 0 ? (
                <Alert tone="warning">
                  Aucun intervenant vérifié n'est disponible sur ce créneau. Vérifiez les profils, les
                  disponibilités et les absences.
                </Alert>
              ) : (
                <div className="flex flex-wrap items-end gap-2">
                  <Select value={workerId} onChange={(event) => setWorkerId(event.target.value)} className="max-w-xs">
                    <option value="">Sélectionner un intervenant</option>
                    {candidates.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.full_name} — {candidate.active_assignments} mission(s)
                      </option>
                    ))}
                  </Select>
                  <Button
                    disabled={!workerId}
                    loading={busy === "assign"}
                    onClick={() =>
                      run("assign", () => api.post(`/bookings/${booking.id}/assignments`, { worker_user_id: workerId }), "Intervenant affecté.")
                    }
                  >
                    <Icon name="plus" size={16} /> Affecter
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
          <p className="text-sm font-semibold">Changer le statut</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {BOOKING_STATUSES.filter((value) => value !== "cancelled").map((value) => (
              <Button
                key={value}
                size="sm"
                variant={booking.status === value ? "primary" : "secondary"}
                loading={busy === `status-${value}`}
                onClick={() =>
                  run(`status-${value}`, () => api.patch(`/bookings/${booking.id}`, { status: value }), `Statut : ${statusLabel(value)}`)
                }
              >
                {statusLabel(value)}
              </Button>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            <Field label="Motif d'annulation">
              <Textarea value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} rows={2} />
            </Field>
            <Button
              size="sm"
              variant="danger"
              disabled={cancelReason.trim().length < 3}
              loading={busy === "cancel"}
              onClick={() =>
                run("cancel", () => api.post(`/bookings/${booking.id}/cancel`, { reason: cancelReason }), "Réservation annulée.")
              }
            >
              Annuler la réservation
            </Button>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
          <p className="text-sm font-semibold">Documents</p>
          {detail.documents.length === 0 ? (
            <p className="mt-1 text-xs text-ink-500">Aucun document joint à cette prestation.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {detail.documents.map((document) => (
                <li key={document.id} className="flex items-center justify-between rounded-xl bg-aqua-50 px-3 py-2">
                  <span className="truncate">{document.file_name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => api.download(`/documents/${document.id}/download`, document.file_name)}
                  >
                    Télécharger
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const form = new FormData();
                form.set("owner_type", "booking");
                form.set("owner_id", booking.id);
                form.set("visibility", "shared_client");
                form.set("file", file);
                try {
                  await api.upload("/documents", form);
                  toast.show("Document ajouté à la prestation.");
                  onRefresh();
                } catch (caught) {
                  toast.show(errorMessage(caught), "error");
                } finally {
                  event.target.value = "";
                }
              }}
              className="text-xs"
            />
            <span className="text-xs text-ink-500">PDF, PNG ou JPEG — 10 Mo maximum.</span>
          </div>
        </div>

        {detail.reports.length > 0 ? (
          <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
            <p className="text-sm font-semibold">Comptes rendus</p>
            <ul className="mt-2 space-y-2 text-sm">
              {detail.reports.map((report) => (
                <li key={report.id} className="rounded-xl bg-aqua-50 px-3 py-2">
                  <p className="text-xs text-ink-500">
                    {report.author_name} · {formatDateTime(report.created_at)}
                  </p>
                  <p>{report.summary}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {detail.incidents.length > 0 ? (
          <Alert tone="error" title="Incidents liés à cette prestation">
            {detail.incidents.map((incident) => (
              <p key={incident.id} className="text-xs">
                [{statusLabel(incident.severity)}] {incident.description} ({statusLabel(incident.status)})
              </p>
            ))}
          </Alert>
        ) : null}
      </div>
    </Modal>
  );
}
