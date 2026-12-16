import { useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import { formatDate, formatDateTime, formatMoney, statusLabel } from "../../lib/format";
import { isClosedRequest, REQUEST_STEPS, requestNextStep, requestStepIndex, requestStepLabel } from "../../lib/requestStatus";
import type { Paged, RequestRow } from "../../lib/types";
import { ErrorPanel } from "../../components/data";
import { Button, Card, EmptyState, LoadingBlock, Modal, PageHeader, StatusPill } from "../../components/ui";
import { Icon } from "../../components/icons";

interface QuoteRow {
  id: string;
  reference: string;
  status: string;
  total: number;
  currency: string;
  valid_until: string | null;
  created_at: string;
}

interface RequestDetail {
  request: RequestRow & {
    details: string | null;
    address_line: string | null;
    frequency: string | null;
    rejection_reason: string | null;
    contact_email: string | null;
  };
  quotes: QuoteRow[];
}

const FILTERS = [
  { value: "open", label: "En cours" },
  { value: "converted", label: "Planifiées" },
  { value: "closed", label: "Clôturées" },
  { value: "all", label: "Toutes" },
];

function matchesFilter(status: string, filter: string): boolean {
  if (filter === "all") return true;
  if (filter === "closed") return isClosedRequest(status);
  if (filter === "converted") return status === "converted";
  return ["submitted", "under_review", "quoted", "accepted"].includes(status);
}

function RequestProgress({ status }: { status: string }) {
  if (isClosedRequest(status)) {
    return (
      <p className="mt-3 rounded-2xl bg-ink-900/5 px-3 py-2 text-xs text-ink-700">
        Demande {statusLabel(status).toLowerCase()} — aucune action en attente de votre part.
      </p>
    );
  }

  const current = requestStepIndex(status);

  return (
    <ol className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
      {REQUEST_STEPS.map((step, index) => {
        const done = current >= index;
        return (
          <li key={step} className="flex items-center gap-1">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                done ? "bg-teal-700 text-white" : "bg-white text-ink-500 ring-1 ring-ink-900/10"
              }`}
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <span className={done ? "font-semibold text-teal-800" : "text-ink-500"}>
              {requestStepLabel(step)}
            </span>
            {index < REQUEST_STEPS.length - 1 ? <span className="px-1 text-ink-300">›</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

export function ClientRequestsPage() {
  const [filter, setFilter] = useState("open");
  const [selected, setSelected] = useState<string | null>(null);
  const requests = useApi<Paged<RequestRow>>("/requests?pageSize=100");
  const detail = useApi<RequestDetail>(selected ? `/requests/${selected}` : null);

  const items = (requests.data?.items ?? []).filter((item) => matchesFilter(item.status, filter));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mes demandes"
        subtitle="Chaque demande suit un parcours réel : réception, instruction, devis, acceptation, planification."
        actions={
          <Link to="/demande">
            <Button>
              <Icon name="plus" size={16} /> Nouvelle demande
            </Button>
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setFilter(option.value)}
            className={`rounded-full px-4 py-2 text-sm font-medium ${
              filter === option.value ? "bg-teal-700 text-white" : "bg-white text-ink-700 shadow-sm"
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
      ) : items.length === 0 ? (
        <EmptyState
          title="Aucune demande dans cette vue"
          description="Vos demandes apparaissent ici avec leur référence, leur statut et la prochaine étape."
          action={
            <Link to="/demande">
              <Button>Créer une demande</Button>
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((request) => (
            <li key={request.id}>
              <Card className="flex h-full flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">{request.service_name}</p>
                    <p className="text-xs text-ink-500">
                      {request.reference} · reçue le {formatDateTime(request.created_at)}
                    </p>
                  </div>
                  <StatusPill status={request.status} />
                </div>

                <RequestProgress status={request.status} />

                <p className="mt-3 text-xs leading-relaxed text-ink-600">{requestNextStep(request.status)}</p>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-ink-600">
                  <div>
                    <dt className="text-ink-500">Bénéficiaire</dt>
                    <dd>{request.beneficiary_name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-500">Localité</dt>
                    <dd>{request.locality_name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-500">Début souhaité</dt>
                    <dd>{request.preferred_start_at ? formatDateTime(request.preferred_start_at) : "À définir"}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-500">Fréquence</dt>
                    <dd>{request.frequency ?? "À définir"}</dd>
                  </div>
                </dl>

                <div className="mt-auto pt-4">
                  <Button variant="secondary" size="sm" onClick={() => setSelected(request.id)}>
                    Voir le détail
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={detail.data?.request.service_name ?? "Détail de la demande"}
      >
        {detail.loading ? (
          <LoadingBlock label="Chargement…" />
        ) : detail.error ? (
          <ErrorPanel message={detail.error} />
        ) : detail.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-ink-900">{detail.data.request.reference}</p>
              <StatusPill status={detail.data.request.status} />
            </div>

            <p className="rounded-2xl bg-aqua-50 px-3 py-2 text-xs leading-relaxed text-teal-900">
              {requestNextStep(detail.data.request.status)}
            </p>

            <dl className="grid gap-2 text-xs text-ink-700 sm:grid-cols-2">
              <div>
                <dt className="text-ink-500">Créée le</dt>
                <dd>{formatDateTime(detail.data.request.created_at)}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Personne concernée</dt>
                <dd>{detail.data.request.beneficiary_name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Contact</dt>
                <dd>
                  {detail.data.request.contact_name} · {detail.data.request.contact_phone}
                </dd>
              </div>
              <div>
                <dt className="text-ink-500">Localité</dt>
                <dd>{detail.data.request.locality_name ?? "—"}</dd>
              </div>
              {detail.data.request.address_line ? (
                <div className="sm:col-span-2">
                  <dt className="text-ink-500">Adresse</dt>
                  <dd>{detail.data.request.address_line}</dd>
                </div>
              ) : null}
              {detail.data.request.details ? (
                <div className="sm:col-span-2">
                  <dt className="text-ink-500">Précisions transmises</dt>
                  <dd className="whitespace-pre-line">{detail.data.request.details}</dd>
                </div>
              ) : null}
              {detail.data.request.rejection_reason ? (
                <div className="sm:col-span-2">
                  <dt className="text-ink-500">Motif</dt>
                  <dd>{detail.data.request.rejection_reason}</dd>
                </div>
              ) : null}
            </dl>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-teal-800">Devis</h3>
              {detail.data.quotes.length === 0 ? (
                <p className="mt-2 text-xs text-ink-500">Aucun devis transmis pour le moment.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {detail.data.quotes.map((quote) => (
                    <li key={quote.id} className="rounded-2xl bg-white p-3 ring-1 ring-ink-900/5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-900">{quote.reference}</span>
                        <StatusPill status={quote.status} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-teal-800">
                        {formatMoney(quote.total, quote.currency)}
                      </p>
                      <p className="text-xs text-ink-500">
                        Émis le {formatDate(quote.created_at)}
                        {quote.valid_until ? ` · valable jusqu'au ${formatDate(quote.valid_until)}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {detail.data.quotes.some((quote) => quote.status === "sent") ? (
                <p className="mt-2 text-xs text-ink-600">
                  Pour accepter un devis, contactez ZEINANGE : l'acceptation est enregistrée par nos services avant
                  la planification de la prestation.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
