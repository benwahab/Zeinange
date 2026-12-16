import { useState } from "react";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useSession } from "../../lib/session";
import { formatDateTime, statusLabel } from "../../lib/format";
import { ErrorPanel, NotificationPanel } from "../../components/data";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  PageHeader,
  StatCard,
  StatusPill,
  useToast,
} from "../../components/ui";
import { Icon } from "../../components/icons";

interface Assignment {
  id: string;
  status: string;
  booking_id: string;
  reference: string;
  booking_status: string;
  scheduled_start_at: string;
  scheduled_end_at: string | null;
  recurrence: string | null;
  service_name: string;
  client_name: string;
  locality_name: string | null;
  intervention_id: string | null;
  intervention_status: string | null;
}

interface WorkerOverview {
  role: string;
  profile: { status: string; headline: string | null } | null;
  assignments: { id: string; status: string; reference: string; scheduled_start_at: string; service_name: string }[];
  interventions: { id: string; status: string; reference: string; scheduled_start_at: string; service_name: string }[];
  unread: number;
}

export function WorkerDashboardPage() {
  const { me } = useSession();
  const overview = useApi<WorkerOverview>("/me/overview");
  const missions = useApi<{ items: Assignment[] }>("/me/assignments");

  if (overview.loading) return <LoadingBlock />;
  if (overview.error) return <ErrorPanel message={overview.error} />;

  const proposed = (missions.data?.items ?? []).filter((item) => item.status === "proposed");
  const accepted = (missions.data?.items ?? []).filter((item) => item.status === "accepted");
  const toRun = (missions.data?.items ?? []).filter(
    (item) => item.intervention_status === "scheduled" || item.status === "accepted",
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Espace intervenant"
        title={`Bonjour ${me?.user.full_name.split(" ")[0] ?? ""}`}
        subtitle="Vos propositions de mission, vos interventions du jour et vos comptes rendus."
      />

      {overview.data?.profile?.status === "pending" ? (
        <Alert tone="warning" title="Profil en cours de vérification">
          Votre profil n'est pas encore vérifié. Vous pouvez consulter votre espace, mais les affectations ne
          seront proposées qu'après vérification des pièces et références.
        </Alert>
      ) : null}
      {overview.data?.profile?.status === "suspended" ? (
        <Alert tone="error" title="Profil suspendu">
          Votre profil est suspendu. Contactez l'administration ZEINANGE pour connaître les motifs et les suites.
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Propositions" value={proposed.length} tone="teal" hint="À confirmer" />
        <StatCard label="Missions acceptées" value={accepted.length} tone="mint" />
        <StatCard label="Interventions à venir" value={toRun.length} tone="sand" />
        <StatCard label="Notifications non lues" value={overview.data?.unread ?? 0} tone="mint" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Prochaines interventions</h2>
          {(missions.data?.items ?? []).filter((item) => item.intervention_status).length === 0 ? (
            <EmptyState
              title="Aucune intervention planifiée"
              description="Les missions acceptées apparaissent ici avec les horaires et l'adresse d'intervention."
            />
          ) : (
            <ul className="mt-4 space-y-3">
              {(missions.data?.items ?? [])
                .filter((item) => item.intervention_status)
                .slice(0, 5)
                .map((item) => (
                  <li key={item.id} className="rounded-2xl bg-white/70 p-4 ring-1 ring-ink-900/5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{item.service_name}</p>
                        <p className="text-xs text-ink-500">
                          {item.reference} · {formatDateTime(item.scheduled_start_at)}
                        </p>
                      </div>
                      <StatusPill status={item.intervention_status ?? item.status} />
                    </div>
                  </li>
                ))}
            </ul>
          )}
        </Card>
        <NotificationPanel />
      </div>
    </div>
  );
}

export function WorkerMissionsPage() {
  const toast = useToast();
  const missions = useApi<{ items: Assignment[] }>("/me/assignments");
  const [busy, setBusy] = useState<string | null>(null);

  const respond = async (assignmentId: string, status: "accepted" | "declined") => {
    setBusy(assignmentId);
    try {
      await api.patch(`/assignments/${assignmentId}`, { status });
      toast.show(status === "accepted" ? "Mission acceptée." : "Mission déclinée.");
      missions.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setBusy(null);
    }
  };

  const items = missions.data?.items ?? [];
  const proposed = items.filter((item) => item.status === "proposed");
  const others = items.filter((item) => item.status !== "proposed");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mes missions"
        subtitle="Acceptez ou déclinez les propositions d'affectation. Une mission acceptée engage votre disponibilité."
      />

      {missions.loading ? (
        <LoadingBlock />
      ) : missions.error ? (
        <ErrorPanel message={missions.error} />
      ) : (
        <>
          <section aria-labelledby="propositions">
            <h2 id="propositions" className="text-sm font-semibold uppercase tracking-wide text-teal-800">
              Propositions en attente ({proposed.length})
            </h2>
            {proposed.length === 0 ? (
              <p className="mt-3 text-sm text-ink-500">Aucune proposition en attente.</p>
            ) : (
              <ul className="mt-3 grid gap-3 md:grid-cols-2">
                {proposed.map((item) => (
                  <li key={item.id}>
                    <Card>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{item.service_name}</p>
                          <p className="text-xs text-ink-500">{item.reference}</p>
                        </div>
                        <StatusPill status={item.status} />
                      </div>
                      <dl className="mt-3 space-y-1 text-xs text-ink-600">
                        <div className="flex justify-between gap-2">
                          <dt>Client</dt>
                          <dd>{item.client_name}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt>Début</dt>
                          <dd>{formatDateTime(item.scheduled_start_at)}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt>Localité</dt>
                          <dd>{item.locality_name ?? "—"}</dd>
                        </div>
                      </dl>
                      <div className="mt-4 flex gap-2">
                        <Button
                          size="sm"
                          loading={busy === item.id}
                          onClick={() => respond(item.id, "accepted")}
                        >
                          Accepter
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busy === item.id}
                          onClick={() => respond(item.id, "declined")}
                        >
                          Décliner
                        </Button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="historique">
            <h2 id="historique" className="text-sm font-semibold uppercase tracking-wide text-teal-800">
              Historique des affectations
            </h2>
            {others.length === 0 ? (
              <p className="mt-3 text-sm text-ink-500">Aucune affectation enregistrée.</p>
            ) : (
              <ul className="mt-3 divide-y divide-ink-900/5 rounded-3xl bg-white/80 px-4">
                {others.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium">{item.service_name}</p>
                      <p className="text-xs text-ink-500">
                        {item.reference} · {formatDateTime(item.scheduled_start_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-ink-500">
                      <span>{statusLabel(item.intervention_status ?? item.status)}</span>
                      <StatusPill status={item.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <Card>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-aqua-100 text-teal-800">
            <Icon name="shield" size={20} />
          </span>
          <div>
            <p className="text-sm font-semibold">Rappel de confidentialité</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-600">
              Les informations des bénéficiaires (santé, adresse, consignes d'accès) sont strictement
              confidentielles. Elles ne doivent être utilisées que pour la réalisation de la mission affectée.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
