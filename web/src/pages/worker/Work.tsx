import { useState } from "react";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { formatDateTime, statusLabel } from "../../lib/format";
import { ErrorPanel, Pagination } from "../../components/data";
import {
  Alert,
  Button,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from "../../components/ui";
import { Icon } from "../../components/icons";

interface InterventionRow {
  id: string;
  status: string;
  check_in_at: string | null;
  check_out_at: string | null;
  booking_id: string;
  reference: string;
  scheduled_start_at: string;
  scheduled_end_at: string | null;
  service_name: string;
  client_name: string;
  locality_name: string | null;
  reports_count: number;
}

interface InterventionDetail {
  intervention: {
    id: string;
    status: string;
    check_in_at: string | null;
    check_out_at: string | null;
    check_in_note: string | null;
    check_out_note: string | null;
    booking_reference: string;
    scheduled_start_at: string;
    scheduled_end_at: string | null;
    address_line: string | null;
    access_notes: string | null;
    security_notes: string | null;
    service_name: string;
    client_name: string;
  };
  reports: { id: string; summary: string; observations: string | null; created_at: string; author_name: string }[];
}

export function WorkerInterventionsPage() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const interventions = useApi<{ items: InterventionRow[]; total: number; pageSize: number }>(
    `/interventions?page=${page}${status ? `&status=${status}` : ""}`,
    [page, status],
  );
  const detail = useApi<InterventionDetail>(selected ? `/interventions/${selected}` : null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mes interventions"
        subtitle="Prise de service, fin de service, comptes rendus et incidents. Chaque action est horodatée."
      />

      <div className="flex flex-wrap items-center gap-2">
        {[
          { value: "", label: "Toutes" },
          { value: "scheduled", label: "Planifiées" },
          { value: "in_progress", label: "En cours" },
          { value: "completed", label: "Terminées" },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => {
              setStatus(option.value);
              setPage(1);
            }}
            className={`rounded-full px-4 py-2 text-sm font-medium ${
              status === option.value ? "bg-teal-700 text-white" : "bg-white text-ink-700 shadow-sm"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {interventions.loading ? (
        <LoadingBlock />
      ) : interventions.error ? (
        <ErrorPanel message={interventions.error} />
      ) : (interventions.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title="Aucune intervention"
          description="Les interventions apparaissent dès qu'une mission est acceptée et planifiée."
        />
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {interventions.data!.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setSelected(item.id)}
                  className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{item.service_name}</p>
                      <p className="text-xs text-ink-500">
                        {item.reference} · {item.client_name}
                      </p>
                    </div>
                    <StatusPill status={item.status} />
                  </div>
                  <p className="mt-3 text-sm text-ink-700">{formatDateTime(item.scheduled_start_at)}</p>
                  <div className="mt-2 flex items-center justify-between text-xs text-ink-500">
                    <span>{item.locality_name ?? "Adresse communiquée après affectation"}</span>
                    <span>{item.reports_count} compte(s) rendu(s)</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            total={interventions.data?.total ?? 0}
            pageSize={interventions.data?.pageSize ?? 20}
            onChange={setPage}
          />
        </>
      )}

      <InterventionModal
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          interventions.reload();
        }}
        detail={detail.data}
        loading={detail.loading}
        onRefresh={detail.reload}
      />
    </div>
  );
}

function InterventionModal({
  open,
  onClose,
  detail,
  loading,
  onRefresh,
}: {
  open: boolean;
  onClose: () => void;
  detail: InterventionDetail | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [report, setReport] = useState({ summary: "", observations: "" });
  const [incident, setIncident] = useState({ severity: "medium", description: "" });
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (action: string, callback: () => Promise<unknown>, success: string) => {
    setBusy(action);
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

  const intervention = detail?.intervention;

  return (
    <Modal open={open} onClose={onClose} title="Intervention">
      {loading || !detail || !intervention ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-base font-semibold">{intervention.service_name}</p>
              <p className="text-xs text-ink-500">
                {intervention.booking_reference} · {intervention.client_name}
              </p>
            </div>
            <StatusPill status={intervention.status} />
          </div>

          <dl className="grid gap-2 rounded-2xl bg-aqua-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-500">Début prévu</dt>
              <dd className="font-medium">{formatDateTime(intervention.scheduled_start_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Fin prévue</dt>
              <dd className="font-medium">
                {intervention.scheduled_end_at ? formatDateTime(intervention.scheduled_end_at) : "—"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-ink-500">Adresse d'intervention</dt>
              <dd className="font-medium">{intervention.address_line ?? "Communiquée par le responsable"}</dd>
            </div>
            {intervention.access_notes ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-500">Consignes d'accès</dt>
                <dd className="font-medium">{intervention.access_notes}</dd>
              </div>
            ) : null}
            {intervention.security_notes ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-500">Consignes de sécurité</dt>
                <dd className="font-medium">{intervention.security_notes}</dd>
              </div>
            ) : null}
          </dl>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
            <p className="text-sm font-semibold">Pointage</p>
            <p className="mt-1 text-xs text-ink-500">
              Arrivée : {intervention.check_in_at ? formatDateTime(intervention.check_in_at) : "non pointée"} · Fin :{" "}
              {intervention.check_out_at ? formatDateTime(intervention.check_out_at) : "non pointée"}
            </p>
            <Field label="Note de pointage (facultatif)">
              <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} />
            </Field>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={intervention.status !== "scheduled"}
                loading={busy === "check-in"}
                onClick={() =>
                  run("check-in", () => api.post(`/interventions/${intervention.id}/check-in`, { note: note || undefined }), "Prise de service enregistrée.")
                }
              >
                <Icon name="clock" size={16} /> Prendre le service
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={intervention.status !== "in_progress"}
                loading={busy === "check-out"}
                onClick={() =>
                  run("check-out", () => api.post(`/interventions/${intervention.id}/check-out`, { note: note || undefined }), "Fin de service enregistrée.")
                }
              >
                Terminer le service
              </Button>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
            <p className="text-sm font-semibold">Compte rendu</p>
            <div className="mt-2 space-y-3">
              <Field label="Résumé de l'intervention" required>
                <Textarea
                  value={report.summary}
                  onChange={(event) => setReport({ ...report, summary: event.target.value })}
                  rows={3}
                  placeholder="Déroulement, état général, actions réalisées…"
                />
              </Field>
              <Field label="Observations (facultatif)">
                <Textarea
                  value={report.observations}
                  onChange={(event) => setReport({ ...report, observations: event.target.value })}
                  rows={2}
                />
              </Field>
              <Button
                size="sm"
                disabled={report.summary.trim().length < 3}
                loading={busy === "report"}
                onClick={() =>
                  run(
                    "report",
                    () => api.post(`/interventions/${intervention.id}/reports`, {
                      summary: report.summary,
                      observations: report.observations || undefined,
                    }),
                    "Compte rendu enregistré.",
                  )
                }
              >
                Enregistrer le compte rendu
              </Button>
            </div>
          </div>

          {detail.reports.length > 0 ? (
            <div>
              <p className="text-sm font-semibold">Comptes rendus enregistrés</p>
              <ul className="mt-2 space-y-2">
                {detail.reports.map((item) => (
                  <li key={item.id} className="rounded-2xl bg-aqua-50 p-3 text-sm">
                    <p className="text-xs text-ink-500">
                      {item.author_name} · {formatDateTime(item.created_at)}
                    </p>
                    <p className="mt-1">{item.summary}</p>
                    {item.observations ? <p className="mt-1 text-xs text-ink-600">{item.observations}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rounded-2xl bg-rose-50/60 p-4 ring-1 ring-rose-500/20">
            <p className="text-sm font-semibold text-rose-900">Signaler un incident</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-[140px_1fr]">
              <Field label="Gravité">
                <Select
                  value={incident.severity}
                  onChange={(event) => setIncident({ ...incident, severity: event.target.value })}
                >
                  <option value="low">Faible</option>
                  <option value="medium">Moyenne</option>
                  <option value="high">Élevée</option>
                  <option value="critical">Critique</option>
                </Select>
              </Field>
              <Field label="Description" required>
                <Textarea
                  value={incident.description}
                  onChange={(event) => setIncident({ ...incident, description: event.target.value })}
                  rows={2}
                />
              </Field>
            </div>
            <Button
              size="sm"
              variant="danger"
              className="mt-3"
              disabled={incident.description.trim().length < 5}
              loading={busy === "incident"}
              onClick={() =>
                run(
                  "incident",
                  () => api.post("/incidents", {
                    intervention_id: intervention.id,
                    severity: incident.severity,
                    description: incident.description,
                  }),
                  "Incident transmis à l'administration.",
                )
              }
            >
              Transmettre l'incident
            </Button>
            <p className="mt-2 text-xs text-rose-800">
              En cas de danger immédiat, contactez les services d'urgence compétents avant de renseigner
              l'incident.
            </p>
          </div>

          <Alert tone="info">
            Statut de l'intervention : {statusLabel(intervention.status)}. Les actions déjà réalisées ne peuvent pas
            être rejouées : le système refuse les doubles pointages.
          </Alert>
        </div>
      )}
    </Modal>
  );
}
