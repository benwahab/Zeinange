import { useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import { useSession } from "../../lib/session";
import { api, errorMessage } from "../../lib/api";
import { formatDate, formatDateTime, formatMoney } from "../../lib/format";
import type { BookingRow, Paged, RequestRow } from "../../lib/types";
import { ErrorPanel } from "../../components/data";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatCard,
  StatusPill,
  Textarea,
  useToast,
} from "../../components/ui";
import { Icon } from "../../components/icons";
import { EmailVerificationNotice } from "../../components/EmailVerificationNotice";

// ------------------------------------------------------------------ demandes

export function ClientRequestsPage() {
  const [status, setStatus] = useState("");
  const requests = useApi<Paged<RequestRow>>(`/requests?pageSize=50${status ? `&status=${status}` : ""}`);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mes demandes"
        subtitle="Suivez l'instruction de vos demandes et les devis associés."
        actions={
          <Link to="/demande">
            <Button>
              <Icon name="plus" size={16} /> Nouvelle demande
            </Button>
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {[
          { value: "", label: "Toutes" },
          { value: "submitted", label: "Reçues" },
          { value: "under_review", label: "En instruction" },
          { value: "quoted", label: "Devis transmis" },
          { value: "accepted", label: "Acceptées" },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setStatus(option.value)}
            className={`rounded-full px-4 py-2 text-sm font-medium ${
              status === option.value ? "bg-teal-700 text-white" : "bg-white text-ink-700 shadow-sm"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {requests.loading ? (
        <LoadingBlock />
      ) : requests.error ? (
        <ErrorPanel message={requests.error} />
      ) : (requests.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title="Aucune demande"
          description="Vos demandes apparaîtront ici avec leur statut et leur référence."
          action={
            <Link to="/demande">
              <Button>Créer une demande</Button>
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {requests.data!.items.map((request) => (
            <li key={request.id}>
              <Card className="h-full">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">{request.service_name}</p>
                    <p className="text-xs text-ink-500">{request.reference}</p>
                  </div>
                  <StatusPill status={request.status} />
                </div>
                <dl className="mt-3 space-y-1 text-xs text-ink-600">
                  <div className="flex justify-between gap-2">
                    <dt>Reçue le</dt>
                    <dd>{formatDateTime(request.created_at)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Début souhaité</dt>
                    <dd>{request.preferred_start_at ? formatDateTime(request.preferred_start_at) : "À définir"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Bénéficiaire</dt>
                    <dd>{request.beneficiary_name ?? "—"}</dd>
                  </div>
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ réservations

interface BookingDetail {
  booking: BookingRow & { client_id: string; service_id: string; notes: string | null };
  assignments: { id: string; worker_name: string; status: string }[];
  intervention: { id: string; status: string; check_in_at: string | null; check_out_at: string | null } | null;
  reports: { id: string; summary: string; observations: string | null; created_at: string; author_name: string }[];
  documents: { id: string; file_name: string; created_at: string }[];
  evaluation: { id: string; rating: number; comment: string | null } | null;
}

export function ClientBookingsPage() {
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const bookings = useApi<Paged<BookingRow>>(`/bookings?pageSize=50${status ? `&status=${status}` : ""}`);
  const detail = useApi<BookingDetail>(selected ? `/bookings/${selected}` : null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mes prestations"
        subtitle="Horaires, intervenants, comptes rendus et évaluations de vos prestations."
      />

      <div className="flex flex-wrap items-center gap-2">
        {[
          { value: "", label: "Toutes" },
          { value: "pending", label: "En attente" },
          { value: "assigned", label: "Affectées" },
          { value: "in_progress", label: "En cours" },
          { value: "completed", label: "Terminées" },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setStatus(option.value)}
            className={`rounded-full px-4 py-2 text-sm font-medium ${
              status === option.value ? "bg-teal-700 text-white" : "bg-white text-ink-700 shadow-sm"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {bookings.loading ? (
        <LoadingBlock />
      ) : bookings.error ? (
        <ErrorPanel message={bookings.error} />
      ) : (bookings.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title="Aucune prestation"
          description="Les prestations confirmées apparaissent ici avec leur suivi."
          action={
            <Link to="/services">
              <Button variant="secondary">Voir les prestations</Button>
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {bookings.data!.items.map((booking) => (
            <li key={booking.id}>
              <button
                type="button"
                onClick={() => setSelected(booking.id)}
                className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">{booking.service_name}</p>
                    <p className="text-xs text-ink-500">{booking.reference}</p>
                  </div>
                  <StatusPill status={booking.status} />
                </div>
                <p className="mt-3 text-sm text-ink-700">{formatDateTime(booking.scheduled_start_at)}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-ink-500">
                  <span>{booking.locality_name ?? "Localité à confirmer"}</span>
                  <span>{formatMoney(booking.price_amount, booking.currency)}</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <BookingModal
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          bookings.reload();
        }}
        detail={detail.data}
        loading={detail.loading}
        onRefresh={detail.reload}
      />
    </div>
  );
}

function BookingModal({
  open,
  onClose,
  detail,
  loading,
  onRefresh,
}: {
  open: boolean;
  onClose: () => void;
  detail: BookingDetail | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const submitEvaluation = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      await api.post(`/bookings/${detail.booking.id}/evaluation`, { rating, comment: comment || undefined });
      toast.show("Merci, votre évaluation a été enregistrée.");
      onRefresh();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Détail de la prestation">
      {loading || !detail ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-base font-semibold">{detail.booking.service_name}</p>
              <p className="text-xs text-ink-500">{detail.booking.reference}</p>
            </div>
            <StatusPill status={detail.booking.status} />
          </div>

          <dl className="grid gap-2 rounded-2xl bg-aqua-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-500">Début planifié</dt>
              <dd className="font-medium">{formatDateTime(detail.booking.scheduled_start_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Fin planifiée</dt>
              <dd className="font-medium">
                {detail.booking.scheduled_end_at ? formatDateTime(detail.booking.scheduled_end_at) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Montant</dt>
              <dd className="font-medium">{formatMoney(detail.booking.price_amount, detail.booking.currency)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Intervenants</dt>
              <dd className="font-medium">
                {detail.assignments.length === 0
                  ? "En cours d'affectation"
                  : detail.assignments.map((assignment) => assignment.worker_name).join(", ")}
              </dd>
            </div>
          </dl>

          {detail.intervention ? (
            <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
              <p className="text-sm font-semibold">Suivi de l'intervention</p>
              <p className="mt-1 text-xs text-ink-500">
                Arrivée : {detail.intervention.check_in_at ? formatDateTime(detail.intervention.check_in_at) : "—"} ·
                Fin : {detail.intervention.check_out_at ? formatDateTime(detail.intervention.check_out_at) : "—"}
              </p>
            </div>
          ) : null}

          {detail.reports.length > 0 ? (
            <div>
              <p className="text-sm font-semibold">Comptes rendus</p>
              <ul className="mt-2 space-y-2">
                {detail.reports.map((report) => (
                  <li key={report.id} className="rounded-2xl bg-white p-3 text-sm ring-1 ring-ink-900/5">
                    <p className="text-xs text-ink-500">
                      {report.author_name} · {formatDateTime(report.created_at)}
                    </p>
                    <p className="mt-1 text-ink-800">{report.summary}</p>
                    {report.observations ? (
                      <p className="mt-1 text-xs text-ink-600">{report.observations}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {detail.documents.length > 0 ? (
            <div>
              <p className="text-sm font-semibold">Documents</p>
              <ul className="mt-2 space-y-2">
                {detail.documents.map((document) => (
                  <li key={document.id} className="flex items-center justify-between rounded-2xl bg-white p-3 text-sm ring-1 ring-ink-900/5">
                    <span>{document.file_name}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => api.download(`/documents/${document.id}/download`, document.file_name)}
                    >
                      Télécharger
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {detail.booking.status === "completed" ? (
            detail.evaluation ? (
              <Alert tone="success" title="Prestation évaluée">
                Note : {detail.evaluation.rating}/5 {detail.evaluation.comment ? `— ${detail.evaluation.comment}` : ""}
              </Alert>
            ) : (
              <div className="rounded-2xl bg-mint-50 p-4">
                <p className="text-sm font-semibold text-teal-900">Évaluer cette prestation</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-[120px_1fr]">
                  <Field label="Note">
                    <Select value={rating} onChange={(event) => setRating(Number(event.target.value))}>
                      {[5, 4, 3, 2, 1].map((value) => (
                        <option key={value} value={value}>
                          {value} / 5
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Commentaire (facultatif)">
                    <Textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={2} />
                  </Field>
                </div>
                <Button className="mt-3" loading={saving} onClick={submitEvaluation}>
                  Envoyer mon évaluation
                </Button>
              </div>
            )
          ) : null}
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ proches

interface Beneficiary {
  id: string;
  full_name: string;
  relationship: string | null;
  birth_year: number | null;
  mobility_notes: string | null;
  care_notes: string | null;
  health_notes: string | null;
  address_line: string | null;
}

export function ClientBeneficiariesPage() {
  const toast = useToast();
  const beneficiaries = useApi<{ items: Beneficiary[]; sensitive_fields: boolean }>("/beneficiaries");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    relationship: "",
    birth_year: "",
    address_line: "",
    mobility_notes: "",
  });
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post("/beneficiaries", {
        full_name: form.full_name,
        relationship: form.relationship || undefined,
        birth_year: form.birth_year ? Number(form.birth_year) : undefined,
        address_line: form.address_line || undefined,
        mobility_notes: form.mobility_notes || undefined,
      });
      toast.show("Proche ajouté à votre dossier.");
      setOpen(false);
      setForm({ full_name: "", relationship: "", birth_year: "", address_line: "", mobility_notes: "" });
      beneficiaries.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mes proches"
        subtitle="Les personnes accompagnées par ZEINANGE. Ces informations ne sont visibles que par les intervenants affectés."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Icon name="plus" size={16} /> Ajouter un proche
          </Button>
        }
      />

      {beneficiaries.loading ? (
        <LoadingBlock />
      ) : beneficiaries.error ? (
        <ErrorPanel message={beneficiaries.error} />
      ) : (beneficiaries.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title="Aucun proche enregistré"
          description="Ajoutez les personnes pour lesquelles vous souhaitez une prestation."
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {beneficiaries.data!.items.map((beneficiary) => (
            <li key={beneficiary.id}>
              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">{beneficiary.full_name}</p>
                    <p className="text-xs text-ink-500">
                      {beneficiary.relationship ?? "Lien non précisé"}
                      {beneficiary.birth_year ? ` · né(e) en ${beneficiary.birth_year}` : ""}
                    </p>
                  </div>
                </div>
                <dl className="mt-3 space-y-1 text-xs text-ink-600">
                  <div className="flex justify-between gap-2">
                    <dt>Adresse</dt>
                    <dd>{beneficiary.address_line ?? "Non renseignée"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Mobilité</dt>
                    <dd>{beneficiary.mobility_notes ?? "—"}</dd>
                  </div>
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Ajouter un proche"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button onClick={submit} loading={saving} disabled={form.full_name.trim().length < 2}>
              Enregistrer
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nom complet" required>
            <input
              required
              minLength={2}
              value={form.full_name}
              onChange={(event) => setForm({ ...form, full_name: event.target.value })}
              className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Lien avec vous" hint="Ex. : mère, père, enfant">
              <input
                value={form.relationship}
                onChange={(event) => setForm({ ...form, relationship: event.target.value })}
                className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
              />
            </Field>
            <Field label="Année de naissance">
              <input
                type="number"
                min={1900}
                max={new Date().getFullYear()}
                value={form.birth_year}
                onChange={(event) => setForm({ ...form, birth_year: event.target.value })}
                className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
              />
            </Field>
          </div>
          <Field label="Adresse du domicile" hint="Utilisée pour organiser la prestation">
            <input
              value={form.address_line}
              onChange={(event) => setForm({ ...form, address_line: event.target.value })}
              className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
            />
          </Field>
          <Field label="Informations utiles" hint="Mobilité, habitudes, précautions particulières">
            <textarea
              value={form.mobility_notes}
              onChange={(event) => setForm({ ...form, mobility_notes: event.target.value })}
              rows={3}
              className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ factures

interface Invoice {
  id: string;
  reference: string;
  status: string;
  total: number;
  amount_paid: number;
  currency: string;
  issued_at: string | null;
  due_at: string | null;
  created_at: string;
}

export function ClientInvoicesPage() {
  const invoices = useApi<Paged<Invoice>>("/invoices?pageSize=50");

  const outstanding = (invoices.data?.items ?? []).reduce(
    (sum, invoice) => sum + Math.max(0, invoice.total - invoice.amount_paid),
    0,
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Mes factures" subtitle="Factures émises par ZEINANGE et suivi des règlements." />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Factures" value={invoices.data?.items.length ?? 0} tone="mint" />
        <StatCard label="Solde à régler" value={formatMoney(outstanding)} tone={outstanding > 0 ? "rose" : "mint"} />
        <StatCard label="Devise" value="XOF" tone="sand" hint="Franc CFA" />
      </div>

      {invoices.loading ? (
        <LoadingBlock />
      ) : invoices.error ? (
        <ErrorPanel message={invoices.error} />
      ) : (invoices.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucune facture" description="Vos factures apparaîtront ici après la réalisation des prestations." />
      ) : (
        <ul className="space-y-3">
          {invoices.data!.items.map((invoice) => (
            <li key={invoice.id}>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">{invoice.reference}</p>
                    <p className="text-xs text-ink-500">
                      Émise le {formatDate(invoice.issued_at ?? invoice.created_at)}
                      {invoice.due_at ? ` · échéance ${formatDate(invoice.due_at)}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{formatMoney(invoice.total, invoice.currency)}</p>
                    <p className="text-xs text-ink-500">
                      Réglé : {formatMoney(invoice.amount_paid, invoice.currency)}
                    </p>
                  </div>
                  <StatusPill status={invoice.status} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ profil

export function ClientProfilePage() {
  const toast = useToast();
  const { me } = useSession();
  const [password, setPassword] = useState({ current: "", next: "", confirm: "" });
  const [saving, setSaving] = useState(false);

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.next !== password.confirm) {
      toast.show("Les nouveaux mots de passe ne correspondent pas.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.post("/auth/password", { current_password: password.current, new_password: password.next });
      toast.show("Mot de passe mis à jour.");
      setPassword({ current: "", next: "", confirm: "" });
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Mon profil" subtitle="Informations de votre compte et sécurité." />

      <EmailVerificationNotice />

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Compte</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-500">Nom</dt>
            <dd className="font-medium">{me?.user.full_name}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">E-mail</dt>
            <dd className="font-medium">{me?.user.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Téléphone</dt>
            <dd className="font-medium">{me?.user.phone ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Profil</dt>
            <dd className="font-medium">{me?.user.role_name}</dd>
          </div>
        </dl>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Changer le mot de passe</h2>
        <form onSubmit={changePassword} className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label="Mot de passe actuel" required>
            <input
              type="password"
              required
              value={password.current}
              onChange={(event) => setPassword({ ...password, current: event.target.value })}
              className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
            />
          </Field>
          <Field label="Nouveau mot de passe" required hint="10 caractères minimum">
            <input
              type="password"
              required
              minLength={10}
              value={password.next}
              onChange={(event) => setPassword({ ...password, next: event.target.value })}
              className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
            />
          </Field>
          <Field label="Confirmation" required>
            <input
              type="password"
              required
              minLength={10}
              value={password.confirm}
              onChange={(event) => setPassword({ ...password, confirm: event.target.value })}
              className="w-full rounded-2xl border border-ink-300/50 bg-white px-4 py-2.5 text-sm"
            />
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" loading={saving}>
              Mettre à jour
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
