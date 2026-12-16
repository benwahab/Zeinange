import { useState } from "react";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { formatDateTime, statusLabel } from "../../lib/format";
import { ErrorPanel, Pagination } from "../../components/data";
import {
  Button,
  Card,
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

// ------------------------------------------------------------------ incidents

interface IncidentRow {
  id: string;
  severity: string;
  status: string;
  description: string;
  booking_reference: string | null;
  reporter_name: string | null;
  created_at: string;
}

export function AdminIncidentsPage() {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<IncidentRow | null>(null);
  const [resolution, setResolution] = useState("");
  const incidents = useApi<{ items: IncidentRow[] }>(`/incidents?pageSize=100${status ? `&status=${status}` : ""}`);

  const resolve = async (newStatus: "in_review" | "resolved" | "escalated") => {
    if (!selected) return;
    try {
      await api.patch(`/incidents/${selected.id}`, {
        status: newStatus,
        resolution: resolution || undefined,
      });
      toast.show(`Incident : ${statusLabel(newStatus).toLowerCase()}.`);
      setSelected(null);
      setResolution("");
      incidents.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Incidents et qualité"
        subtitle="Signalements des intervenants : traitement, escalade et clôture documentée."
      />

      <Select value={status} onChange={(event) => setStatus(event.target.value)} className="max-w-56">
        <option value="">Tous les statuts</option>
        {["open", "in_review", "escalated", "resolved"].map((value) => (
          <option key={value} value={value}>
            {statusLabel(value)}
          </option>
        ))}
      </Select>

      {incidents.loading ? (
        <LoadingBlock />
      ) : incidents.error ? (
        <ErrorPanel message={incidents.error} />
      ) : (incidents.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucun incident" description="Les incidents signalés par les intervenants apparaissent ici." />
      ) : (
        <ul className="space-y-3">
          {incidents.data!.items.map((incident) => (
            <li key={incident.id}>
              <button
                type="button"
                onClick={() => setSelected(incident)}
                className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:shadow-float"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{incident.description.slice(0, 90)}</p>
                    <p className="text-xs text-ink-500">
                      {incident.booking_reference ?? "Sans prestation"} · {incident.reporter_name ?? "Auteur inconnu"} ·{" "}
                      {formatDateTime(incident.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={incident.severity} />
                    <StatusPill status={incident.status} />
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Traitement de l'incident">
        {selected ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StatusPill status={selected.severity} />
              <StatusPill status={selected.status} />
            </div>
            <p className="text-sm text-ink-800">{selected.description}</p>
            <p className="text-xs text-ink-500">
              {selected.booking_reference ?? "Sans prestation"} · {formatDateTime(selected.created_at)}
            </p>
            <Field label="Résolution / commentaire">
              <Textarea value={resolution} onChange={(event) => setResolution(event.target.value)} rows={3} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => resolve("in_review")}>
                Prendre en charge
              </Button>
              <Button size="sm" variant="danger" onClick={() => resolve("escalated")}>
                Escalader
              </Button>
              <Button size="sm" disabled={resolution.trim().length < 5} onClick={() => resolve("resolved")}>
                Clôturer
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ réclamations

interface ComplaintRow {
  id: string;
  reference: string;
  subject: string;
  message: string;
  status: string;
  severity: string;
  client_name: string | null;
  created_at: string;
}

export function AdminComplaintsPage() {
  const toast = useToast();
  const [selected, setSelected] = useState<ComplaintRow | null>(null);
  const [resolution, setResolution] = useState("");
  const [form, setForm] = useState({ client_id: "", subject: "", message: "", severity: "medium" });
  const [creating, setCreating] = useState(false);
  const complaints = useApi<{ items: ComplaintRow[] }>("/complaints?pageSize=100");
  const clients = useApi<{ items: { id: string; full_name: string }[] }>("/clients?pageSize=100");

  const update = async (status: "in_review" | "resolved" | "closed") => {
    if (!selected) return;
    try {
      await api.patch(`/complaints/${selected.id}`, { status, resolution: resolution || undefined });
      toast.show("Réclamation mise à jour.");
      setSelected(null);
      setResolution("");
      complaints.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  const create = async () => {
    try {
      await api.post("/complaints", {
        client_id: form.client_id || undefined,
        subject: form.subject,
        message: form.message,
        severity: form.severity,
      });
      toast.show("Réclamation enregistrée.");
      setCreating(false);
      setForm({ client_id: "", subject: "", message: "", severity: "medium" });
      complaints.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Réclamations"
        subtitle="Suivi des réclamations clients et des actions correctives."
        actions={<Button onClick={() => setCreating(true)}>Enregistrer une réclamation</Button>}
      />

      {complaints.loading ? (
        <LoadingBlock />
      ) : complaints.error ? (
        <ErrorPanel message={complaints.error} />
      ) : (complaints.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucune réclamation" description="Les réclamations enregistrées apparaissent ici." />
      ) : (
        <ul className="space-y-3">
          {complaints.data!.items.map((complaint) => (
            <li key={complaint.id}>
              <button
                type="button"
                onClick={() => setSelected(complaint)}
                className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:shadow-float"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{complaint.subject}</p>
                    <p className="text-xs text-ink-500">
                      {complaint.reference} · {complaint.client_name ?? "Client non identifié"} ·{" "}
                      {formatDateTime(complaint.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={complaint.severity} />
                    <StatusPill status={complaint.status} />
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Réclamation">
        {selected ? (
          <div className="space-y-4">
            <p className="text-sm font-semibold">{selected.subject}</p>
            <p className="text-sm text-ink-700">{selected.message}</p>
            <Field label="Résolution">
              <Textarea value={resolution} onChange={(event) => setResolution(event.target.value)} rows={3} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => update("in_review")}>
                En cours
              </Button>
              <Button size="sm" onClick={() => update("resolved")}>
                Résoudre
              </Button>
              <Button size="sm" variant="ghost" onClick={() => update("closed")}>
                Clore
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouvelle réclamation"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button disabled={form.subject.length < 3 || form.message.length < 5} onClick={create}>
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Client concerné">
            <Select value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value })}>
              <option value="">Non identifié</option>
              {(clients.data?.items ?? []).map((client) => (
                <option key={client.id} value={client.id}>
                  {client.full_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Objet" required>
            <Input value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} />
          </Field>
          <Field label="Description" required>
            <Textarea value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} rows={3} />
          </Field>
          <Field label="Gravité">
            <Select value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}>
              <option value="low">Faible</option>
              <option value="medium">Moyenne</option>
              <option value="high">Élevée</option>
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ journal

interface AuditRow {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  ip: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export function AdminAuditPage() {
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [page, setPage] = useState(1);
  const audit = useApi<{ items: AuditRow[]; total: number; pageSize: number }>(
    `/admin/audit?page=${page}${action ? `&action=${encodeURIComponent(action)}` : ""}${
      entityType ? `&entity_type=${encodeURIComponent(entityType)}` : ""
    }`,
    [page, action, entityType],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Journal d'audit"
        subtitle="Traçabilité des actions sensibles : qui a fait quoi, sur quel dossier, et quand."
      />

      <div className="flex flex-wrap gap-2">
        <Input
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
          }}
          placeholder="Filtrer par action (ex. payment)"
          className="max-w-xs"
        />
        <Select
          value={entityType}
          onChange={(event) => {
            setEntityType(event.target.value);
            setPage(1);
          }}
          className="max-w-56"
        >
          <option value="">Toutes les entités</option>
          {["client", "booking", "assignment", "intervention", "invoice", "payment", "user", "worker", "settings"].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
      </div>

      {audit.loading ? (
        <LoadingBlock />
      ) : audit.error ? (
        <ErrorPanel message={audit.error} />
      ) : (audit.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucune entrée" description="Le journal se remplit à mesure des actions réalisées." />
      ) : (
        <>
          <ul className="space-y-2">
            {audit.data!.items.map((row) => (
              <li key={row.id}>
                <Card className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-semibold">{row.action}</p>
                      <p className="text-xs text-ink-500">
                        {row.actor_email ?? "système"} ({row.actor_role ?? "n/a"}) · {row.entity_type ?? "—"}{" "}
                        {row.entity_id ? `· ${row.entity_id}` : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-ink-500">
                      <p>{formatDateTime(row.created_at)}</p>
                      {row.ip ? <p>IP {row.ip}</p> : null}
                    </div>
                  </div>
                  {row.metadata ? (
                    <pre className="mt-2 overflow-x-auto rounded-2xl bg-ink-900/5 p-3 text-[11px] text-ink-700">
                      {JSON.stringify(row.metadata, null, 2)}
                    </pre>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            total={audit.data?.total ?? 0}
            pageSize={audit.data?.pageSize ?? 50}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
