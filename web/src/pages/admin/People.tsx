import { useState } from "react";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { formatDateTime, statusLabel } from "../../lib/format";
import { ErrorPanel, Pagination } from "../../components/data";
import {
  Alert,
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
import { Icon } from "../../components/icons";

// ------------------------------------------------------------------ clients

interface ClientRow {
  id: string;
  reference: string;
  full_name: string;
  phone: string;
  email: string | null;
  locality_name: string | null;
  agency_name: string | null;
  status: string;
  beneficiaries_count?: number;
  created_at: string;
}

interface ClientDetail {
  client: ClientRow & { address_line: string | null; notes: string | null; user_id: string | null };
  beneficiaries: { id: string; reference: string; full_name: string; relationship: string | null; status: string }[];
  bookings: { id: string; reference: string; status: string; scheduled_start_at: string; service_name: string }[];
}

export function AdminClientsPage() {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", address_line: "", notes: "" });
  const clients = useApi<{ items: ClientRow[]; total: number; pageSize: number }>(
    `/clients?page=${page}${search ? `&search=${encodeURIComponent(search)}` : ""}`,
    [page, search],
  );
  const detail = useApi<ClientDetail>(selected ? `/clients/${selected}` : null);
  const [portalEmail, setPortalEmail] = useState("");
  const [saving, setSaving] = useState(false);

  const createClient = async () => {
    setSaving(true);
    try {
      const response = await api.post<{ id: string }>("/clients", {
        full_name: form.full_name,
        phone: form.phone,
        email: form.email || undefined,
        address_line: form.address_line || undefined,
        notes: form.notes || undefined,
      });
      toast.show("Dossier client créé.");
      setCreating(false);
      setForm({ full_name: "", phone: "", email: "", address_line: "", notes: "" });
      setSelected(response.id);
      clients.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  const createPortal = async () => {
    if (!selected) return;
    try {
      const response = await api.post<{ temporary_password: string }>(`/clients/${selected}/portal`, {
        email: portalEmail,
      });
      toast.show(`Accès créé. Mot de passe temporaire : ${response.temporary_password}`);
      setPortalEmail("");
      detail.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clients et bénéficiaires"
        subtitle="Dossiers clients, personnes accompagnées et accès au portail."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> Nouveau client
          </Button>
        }
      />

      <Input
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
        placeholder="Rechercher un client (nom, téléphone, référence)"
        className="max-w-md"
      />

      {clients.loading ? (
        <LoadingBlock />
      ) : clients.error ? (
        <ErrorPanel message={clients.error} />
      ) : (clients.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucun client" description="Créez un dossier ou convertissez une demande publique." />
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {clients.data!.items.map((client) => (
              <li key={client.id}>
                <button
                  type="button"
                  onClick={() => setSelected(client.id)}
                  className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{client.full_name}</p>
                      <p className="text-xs text-ink-500">{client.reference}</p>
                    </div>
                    <StatusPill status={client.status} />
                  </div>
                  <p className="mt-3 text-xs text-ink-600">{client.phone}</p>
                  <p className="text-xs text-ink-500">
                    {client.locality_name ?? "Localité non renseignée"}
                    {client.agency_name ? ` · ${client.agency_name}` : ""}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            total={clients.data?.total ?? 0}
            pageSize={clients.data?.pageSize ?? 20}
            onChange={setPage}
          />
        </>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouveau client"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button loading={saving} disabled={form.full_name.length < 2 || form.phone.length < 6} onClick={createClient}>
              Créer le dossier
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Nom complet" required>
            <Input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Téléphone" required>
              <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </Field>
            <Field label="E-mail">
              <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </Field>
          </div>
          <Field label="Adresse">
            <Input value={form.address_line} onChange={(event) => setForm({ ...form, address_line: event.target.value })} />
          </Field>
          <Field label="Notes internes">
            <Textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} rows={2} />
          </Field>
        </div>
      </Modal>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Dossier client">
        {detail.loading || !detail.data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-base font-semibold">{detail.data.client.full_name}</p>
              <p className="text-xs text-ink-500">
                {detail.data.client.reference} · {detail.data.client.phone}
              </p>
            </div>

            <div className="rounded-2xl bg-aqua-50 p-4 text-sm">
              <p className="text-xs text-ink-500">Adresse</p>
              <p className="font-medium">{detail.data.client.address_line ?? "Non renseignée"}</p>
              {detail.data.client.notes ? (
                <>
                  <p className="mt-2 text-xs text-ink-500">Notes internes</p>
                  <p className="font-medium">{detail.data.client.notes}</p>
                </>
              ) : null}
            </div>

            <div>
              <p className="text-sm font-semibold">Proches ({detail.data.beneficiaries.length})</p>
              {detail.data.beneficiaries.length === 0 ? (
                <p className="mt-1 text-xs text-ink-500">Aucun bénéficiaire enregistré.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm">
                  {detail.data.beneficiaries.map((beneficiary) => (
                    <li key={beneficiary.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-ink-900/5">
                      <span>
                        {beneficiary.full_name}
                        <span className="text-xs text-ink-500"> · {beneficiary.relationship ?? "lien non précisé"}</span>
                      </span>
                      <StatusPill status={beneficiary.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="text-sm font-semibold">Prestations récentes</p>
              {detail.data.bookings.length === 0 ? (
                <p className="mt-1 text-xs text-ink-500">Aucune prestation.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm">
                  {detail.data.bookings.slice(0, 5).map((booking) => (
                    <li key={booking.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-ink-900/5">
                      <span>
                        {booking.service_name}
                        <span className="text-xs text-ink-500"> · {formatDateTime(booking.scheduled_start_at)}</span>
                      </span>
                      <StatusPill status={booking.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
              <p className="text-sm font-semibold">Accès portail client</p>
              {detail.data.client.user_id ? (
                <p className="mt-1 text-xs text-ink-600">Un compte portail est déjà rattaché à ce dossier.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  <Field label="Adresse e-mail du compte">
                    <Input
                      type="email"
                      value={portalEmail}
                      onChange={(event) => setPortalEmail(event.target.value)}
                      placeholder="client@exemple.com"
                    />
                  </Field>
                  <Button size="sm" disabled={!portalEmail.includes("@")} onClick={createPortal}>
                    Créer l'accès portail
                  </Button>
                  <p className="text-xs text-ink-500">
                    Un mot de passe temporaire est généré : transmettez-le au client, qui devra le changer.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ intervenants

interface WorkerRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  worker_kind: string;
  status: string;
  verification_status: string | null;
  headline: string | null;
  agency_name: string | null;
  active_assignments?: number;
}

export function AdminWorkersPage() {
  const toast = useToast();
  const workers = useApi<{ items: WorkerRow[] }>("/workers?pageSize=100");
  const agencies = useApi<{ items: { id: string; name: string }[] }>("/agencies");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    worker_kind: "employee",
    agency_id: "",
    headline: "",
    skills: "",
    qualifications: "",
  });
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  const createWorker = async () => {
    setSaving(true);
    try {
      const response = await api.post<{ email: string; temporary_password: string }>("/workers", {
        full_name: form.full_name,
        email: form.email,
        phone: form.phone || undefined,
        worker_kind: form.worker_kind,
        agency_id: form.agency_id || undefined,
        headline: form.headline || undefined,
        skills: form.skills || undefined,
        qualifications: form.qualifications || undefined,
      });
      setCreated({ email: response.email, password: response.temporary_password });
      setCreating(false);
      setForm({ full_name: "", email: "", phone: "", worker_kind: "employee", agency_id: "", headline: "", skills: "", qualifications: "" });
      workers.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  const verify = async (id: string, status: "verified" | "rejected" | "suspended") => {
    try {
      await api.post(`/workers/${id}/verify`, { status });
      toast.show(`Profil ${statusLabel(status).toLowerCase()}.`);
      workers.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Intervenants"
        subtitle="Employés et indépendants : vérification des profils, compétences et affectations."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> Nouvel intervenant
          </Button>
        }
      />

      {created ? (
        <Alert tone="success" title="Compte intervenant créé">
          <p className="text-sm">
            Identifiant : <span className="font-semibold">{created.email}</span> — mot de passe temporaire :{" "}
            <span className="font-mono font-semibold">{created.password}</span>
          </p>
          <p className="mt-1 text-xs">
            Transmettez ces informations de façon sécurisée. Le mot de passe doit être changé à la première
            connexion.
          </p>
          <Button size="sm" variant="ghost" className="mt-2" onClick={() => setCreated(null)}>
            J'ai transmis les informations
          </Button>
        </Alert>
      ) : null}

      {workers.loading ? (
        <LoadingBlock />
      ) : workers.error ? (
        <ErrorPanel message={workers.error} />
      ) : (workers.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucun intervenant" description="Créez les comptes des intervenants de votre périmètre." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {workers.data!.items.map((worker) => (
            <li key={worker.id}>
              <Card>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{worker.full_name}</p>
                    <p className="text-xs text-ink-500">
                      {worker.worker_kind === "employee" ? "Employé" : "Indépendant"}
                      {worker.agency_name ? ` · ${worker.agency_name}` : ""}
                    </p>
                  </div>
                  <StatusPill status={worker.verification_status ?? "pending"} />
                </div>
                {worker.headline ? <p className="mt-2 text-xs text-ink-600">{worker.headline}</p> : null}
                <p className="mt-2 text-xs text-ink-500">
                  {worker.email}
                  {worker.phone ? ` · ${worker.phone}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {worker.verification_status !== "verified" ? (
                    <Button size="sm" onClick={() => verify(worker.id, "verified")}>
                      Vérifier
                    </Button>
                  ) : null}
                  {worker.verification_status !== "suspended" ? (
                    <Button size="sm" variant="secondary" onClick={() => verify(worker.id, "suspended")}>
                      Suspendre
                    </Button>
                  ) : null}
                  {worker.verification_status !== "rejected" ? (
                    <Button size="sm" variant="ghost" onClick={() => verify(worker.id, "rejected")}>
                      Rejeter
                    </Button>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouvel intervenant"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button loading={saving} disabled={form.full_name.length < 2 || !form.email.includes("@")} onClick={createWorker}>
              Créer le compte
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nom complet" required>
              <Input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
            </Field>
            <Field label="E-mail" required>
              <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Téléphone">
              <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </Field>
            <Field label="Type">
              <Select value={form.worker_kind} onChange={(event) => setForm({ ...form, worker_kind: event.target.value })}>
                <option value="employee">Employé</option>
                <option value="independent">Indépendant</option>
              </Select>
            </Field>
            <Field label="Agence">
              <Select value={form.agency_id} onChange={(event) => setForm({ ...form, agency_id: event.target.value })}>
                <option value="">Non rattaché</option>
                {(agencies.data?.items ?? []).map((agency) => (
                  <option key={agency.id} value={agency.id}>
                    {agency.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Titre professionnel">
            <Input value={form.headline} onChange={(event) => setForm({ ...form, headline: event.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Compétences">
              <Input value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} />
            </Field>
            <Field label="Qualifications">
              <Input value={form.qualifications} onChange={(event) => setForm({ ...form, qualifications: event.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ utilisateurs

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  status: string;
  role_code: string;
  role_name: string;
  agency_name: string | null;
  last_login_at: string | null;
}

export function AdminUsersPage() {
  const toast = useToast();
  const users = useApi<{ items: UserRow[] }>("/users?pageSize=100");
  const roles = useApi<{ items: { id: string; code: string; name: string }[] }>("/roles");
  const agencies = useApi<{ items: { id: string; name: string }[] }>("/agencies");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", role_code: "agency_manager", agency_id: "", password: "" });
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const createUser = async () => {
    setSaving(true);
    try {
      const response = await api.post<{ email: string; temporary_password: string }>("/users", {
        full_name: form.full_name,
        email: form.email,
        role_code: form.role_code,
        agency_id: form.agency_id || undefined,
        password: form.password || undefined,
      });
      setCreated({ email: response.email, password: response.temporary_password });
      setCreating(false);
      users.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (id: string) => {
    try {
      const response = await api.post<{ temporary_password: string }>(`/users/${id}/reset-password`, {});
      toast.show(`Nouveau mot de passe : ${response.temporary_password}`);
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  const toggleStatus = async (user: UserRow) => {
    try {
      await api.patch(`/users/${user.id}`, { status: user.status === "active" ? "suspended" : "active" });
      toast.show("Statut du compte mis à jour.");
      users.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Utilisateurs et rôles"
        subtitle="Comptes internes, rôles et périmètres. Les permissions sont contrôlées côté serveur."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> Nouvel utilisateur
          </Button>
        }
      />

      {created ? (
        <Alert tone="success" title="Compte créé">
          <p className="text-sm">
            Identifiant : <span className="font-semibold">{created.email}</span> — mot de passe temporaire :{" "}
            <span className="font-mono font-semibold">{created.password}</span>
          </p>
          <Button size="sm" variant="ghost" className="mt-2" onClick={() => setCreated(null)}>
            J'ai transmis les informations
          </Button>
        </Alert>
      ) : null}

      {users.loading ? (
        <LoadingBlock />
      ) : users.error ? (
        <ErrorPanel message={users.error} />
      ) : (
        <ul className="space-y-3">
          {users.data!.items.map((user) => (
            <li key={user.id}>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{user.full_name}</p>
                    <p className="text-xs text-ink-500">
                      {user.email} · {user.role_name}
                      {user.agency_name ? ` · ${user.agency_name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={user.status} />
                    <Button size="sm" variant="secondary" onClick={() => resetPassword(user.id)}>
                      Réinitialiser
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => toggleStatus(user)}>
                      {user.status === "active" ? "Suspendre" : "Réactiver"}
                    </Button>
                  </div>
                </div>
                <p className="mt-2 text-xs text-ink-400">
                  Dernière connexion : {user.last_login_at ? formatDateTime(user.last_login_at) : "jamais"}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouvel utilisateur"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button loading={saving} disabled={form.full_name.length < 2 || !form.email.includes("@")} onClick={createUser}>
              Créer le compte
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Nom complet" required>
            <Input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
          </Field>
          <Field label="E-mail" required>
            <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Rôle" required>
              <Select value={form.role_code} onChange={(event) => setForm({ ...form, role_code: event.target.value })}>
                {(roles.data?.items ?? [])
                  .filter((role) => role.code !== "client")
                  .map((role) => (
                    <option key={role.id} value={role.code}>
                      {role.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Agence" hint="Requis pour un rôle rattaché à une agence">
              <Select value={form.agency_id} onChange={(event) => setForm({ ...form, agency_id: event.target.value })}>
                <option value="">Non rattaché</option>
                {(agencies.data?.items ?? []).map((agency) => (
                  <option key={agency.id} value={agency.id}>
                    {agency.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Mot de passe initial" hint="Facultatif : généré automatiquement si vide">
            <Input
              type="text"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="Généré si laissé vide"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ agences

interface AgencyRow {
  id: string;
  code: string;
  name: string;
  region_name: string;
  locality_name: string | null;
  phone: string | null;
  email: string | null;
  status: string;
  users_count: number;
  bookings_count: number;
}

export function AdminAgenciesPage() {
  const toast = useToast();
  const agencies = useApi<{ items: AgencyRow[] }>("/agencies");
  const regions = useApi<{ items: { id: string; name: string }[] }>("/regions");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", region_id: "reg_zinder", phone: "", email: "" });
  const [saving, setSaving] = useState(false);

  const createAgency = async () => {
    setSaving(true);
    try {
      await api.post("/agencies", {
        code: form.code,
        name: form.name,
        region_id: form.region_id,
        phone: form.phone || undefined,
        email: form.email || undefined,
      });
      toast.show("Agence créée.");
      setCreating(false);
      setForm({ code: "", name: "", region_id: "reg_zinder", phone: "", email: "" });
      agencies.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agences territoriales"
        subtitle="Périmètres opérationnels : chaque agence voit ses clients, ses prestations et ses intervenants."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> Nouvelle agence
          </Button>
        }
      />

      {agencies.loading ? (
        <LoadingBlock />
      ) : agencies.error ? (
        <ErrorPanel message={agencies.error} />
      ) : (agencies.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucune agence" description="Créez la première agence territoriale." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {agencies.data!.items.map((agency) => (
            <li key={agency.id}>
              <Card>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{agency.name}</p>
                    <p className="text-xs text-ink-500">
                      {agency.code} · {agency.region_name}
                      {agency.locality_name ? ` / ${agency.locality_name}` : ""}
                    </p>
                  </div>
                  <StatusPill status={agency.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-ink-600">
                  <div>
                    <dt className="text-ink-400">Comptes</dt>
                    <dd>{agency.users_count}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-400">Prestations</dt>
                    <dd>{agency.bookings_count}</dd>
                  </div>
                </dl>
                {agency.phone ? <p className="mt-2 text-xs text-ink-500">{agency.phone}</p> : null}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouvelle agence"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button loading={saving} disabled={form.name.length < 2 || form.code.length < 2} onClick={createAgency}>
              Créer l'agence
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required hint="Ex. : ZND">
              <Input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} />
            </Field>
            <Field label="Nom" required>
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </Field>
          </div>
          <Field label="Région" required>
            <Select value={form.region_id} onChange={(event) => setForm({ ...form, region_id: event.target.value })}>
              {(regions.data?.items ?? []).map((region) => (
                <option key={region.id} value={region.id}>
                  {region.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Téléphone">
              <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </Field>
            <Field label="E-mail">
              <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
