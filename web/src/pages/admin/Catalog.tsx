import { useEffect, useState } from "react";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { formatDateTime, formatMoney, statusLabel } from "../../lib/format";
import { ErrorPanel } from "../../components/data";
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

// ------------------------------------------------------------------ catalogue

interface ServiceRow {
  id: string;
  code: string;
  name: string;
  slug: string;
  status: string;
  price_mode: string;
  price_amount: number | null;
  currency: string;
  category_name: string;
  requires_regulatory_approval: number;
  summary: string | null;
}

export function AdminCatalogPage() {
  const toast = useToast();
  const services = useApi<{ items: ServiceRow[] }>("/catalog/services");
  const categories = useApi<{ items: { id: string; name: string }[] }>("/catalog/categories");
  const [editing, setEditing] = useState<ServiceRow | null>(null);
  const [form, setForm] = useState({ status: "draft", price_mode: "on_quote", price_amount: "", summary: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setForm({
      status: editing.status,
      price_mode: editing.price_mode,
      price_amount: editing.price_amount ? String(editing.price_amount) : "",
      summary: editing.summary ?? "",
    });
  }, [editing]);

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await api.patch(`/catalog/services/${editing.id}`, {
        status: form.status,
        price_mode: form.price_mode,
        price_amount: form.price_amount ? Number(form.price_amount) : undefined,
        summary: form.summary || undefined,
      });
      toast.show("Prestation mise à jour.");
      setEditing(null);
      services.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Catalogue des prestations"
        subtitle="Publiez ou retirez une prestation, définissez son mode de tarification. Aucun tarif n'est imposé par défaut."
      />

      <Alert tone="info" title="Publication progressive">
        Une prestation n'est visible publiquement que si son statut est « actif ». Le service de sécurité à
        domicile exige en plus l'activation du drapeau dédié dans les paramètres.
      </Alert>

      {services.loading ? (
        <LoadingBlock />
      ) : services.error ? (
        <ErrorPanel message={services.error} />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {services.data!.items.map((service) => (
            <li key={service.id}>
              <Card>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{service.name}</p>
                    <p className="text-xs text-ink-500">
                      {service.category_name} · {service.code}
                    </p>
                  </div>
                  <StatusPill status={service.status} />
                </div>
                {service.summary ? <p className="mt-2 text-xs text-ink-600">{service.summary}</p> : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
                  <span>
                    {service.price_mode === "fixed" && service.price_amount
                      ? formatMoney(service.price_amount, service.currency)
                      : "Tarif sur devis"}
                  </span>
                  {service.requires_regulatory_approval ? (
                    <span className="rounded-full bg-amber-50 px-2 py-1 font-semibold text-amber-800">
                      Validation réglementaire requise
                    </span>
                  ) : null}
                  <Button size="sm" variant="secondary" onClick={() => setEditing(service)}>
                    Modifier
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Catégories</h2>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {(categories.data?.items ?? []).map((category) => (
            <li key={category.id} className="rounded-2xl bg-aqua-50 px-3 py-1.5">
              {category.name}
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? editing.name : ""}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Annuler
            </Button>
            <Button loading={saving} onClick={save}>
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Statut de publication">
            <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              <option value="draft">Brouillon</option>
              <option value="active">Actif (publié)</option>
              <option value="inactive">Inactif</option>
              <option value="archived">Archivé</option>
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mode de tarification">
              <Select
                value={form.price_mode}
                onChange={(event) => setForm({ ...form, price_mode: event.target.value })}
              >
                <option value="on_quote">Sur devis</option>
                <option value="fixed">Montant fixe</option>
              </Select>
            </Field>
            <Field label="Montant (XOF)" hint="Uniquement si tarif fixe">
              <Input
                type="number"
                min={0}
                value={form.price_amount}
                onChange={(event) => setForm({ ...form, price_amount: event.target.value })}
                disabled={form.price_mode !== "fixed"}
              />
            </Field>
          </div>
          <Field label="Résumé public">
            <Textarea value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} rows={3} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ paramètres

interface SettingRow {
  key: string;
  value: string;
  type: string;
  label: string;
  updated_at: string;
}

const BOOLEAN_SETTINGS = [
  "security_service_enabled",
  "catalogue_published",
  "online_payment_enabled",
  "email_notifications_enabled",
  "sms_notifications_enabled",
];

export function AdminSettingsPage() {
  const toast = useToast();
  const settings = useApi<{ items: SettingRow[] }>("/admin/settings");
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings.data) return;
    setValues(Object.fromEntries(settings.data.items.map((item) => [item.key, item.value])));
  }, [settings.data]);

  const save = async () => {
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      for (const item of settings.data?.items ?? []) {
        const current = values[item.key];
        if (current !== undefined && current !== item.value) payload[item.key] = current;
      }
      if (Object.keys(payload).length === 0) {
        toast.show("Aucune modification à enregistrer.");
        return;
      }
      await api.patch("/admin/settings", payload);
      toast.show("Paramètres enregistrés.");
      settings.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Paramètres de la plateforme"
        subtitle="Configuration opérationnelle. Les secrets (clés, jetons) restent hors base et ne sont jamais exposés."
        actions={
          <Button onClick={save} loading={saving}>
            Enregistrer
          </Button>
        }
      />

      {settings.loading ? (
        <LoadingBlock />
      ) : settings.error ? (
        <ErrorPanel message={settings.error} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {settings.data!.items.map((setting) => (
            <Card key={setting.key}>
              <p className="text-sm font-semibold text-ink-900">{setting.label}</p>
              <p className="text-xs text-ink-400">{setting.key}</p>
              <div className="mt-2">
                {BOOLEAN_SETTINGS.includes(setting.key) ? (
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={values[setting.key] === "true"}
                      onChange={(event) =>
                        setValues({ ...values, [setting.key]: event.target.checked ? "true" : "false" })
                      }
                      className="h-5 w-5 rounded border-ink-300 text-teal-700"
                    />
                    {values[setting.key] === "true" ? "Activé" : "Désactivé"}
                  </label>
                ) : (
                  <Input
                    value={values[setting.key] ?? ""}
                    onChange={(event) => setValues({ ...values, [setting.key]: event.target.value })}
                  />
                )}
              </div>
              <p className="mt-2 text-xs text-ink-400">Dernière modification : {formatDateTime(setting.updated_at)}</p>
            </Card>
          ))}
        </div>
      )}

      <Alert tone="warning" title="Service de sécurité à domicile">
        L'activation commerciale de ce service requiert deux actions : le drapeau
        <span className="font-mono"> security_service_enabled</span> et le passage du service au statut « actif »
        dans le catalogue. Ces deux étapes ne doivent être réalisées qu'après vérification des autorisations et
        obligations réglementaires applicables au Niger.
      </Alert>
    </div>
  );
}

// ------------------------------------------------------------------ finance

interface InvoiceRow {
  id: string;
  reference: string;
  status: string;
  client_name: string;
  total: number;
  amount_paid: number;
  currency: string;
  issued_at: string | null;
  due_at: string | null;
  created_at: string;
}

interface FinanceSummary {
  billed: number;
  collected: number;
  outstanding: number;
  invoices_by_status: Record<string, number>;
}

export function AdminFinancePage() {
  const toast = useToast();
  const invoices = useApi<{ items: InvoiceRow[]; total: number }>("/invoices?pageSize=50");
  const summary = useApi<FinanceSummary>("/finance/summary");
  const clients = useApi<{ items: { id: string; full_name: string }[] }>("/clients?pageSize=100");
  const [selected, setSelected] = useState<InvoiceRow | null>(null);
  const [payment, setPayment] = useState({ amount: "", method: "cash", external_reference: "" });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ client_id: "", label: "", quantity: "1", unit_price: "", due_at: "" });
  const [saving, setSaving] = useState(false);

  const createInvoice = async () => {
    setSaving(true);
    try {
      await api.post("/invoices", {
        client_id: form.client_id,
        due_at: form.due_at || undefined,
        items: [
          {
            label: form.label,
            quantity: Number(form.quantity) || 1,
            unit_price: Number(form.unit_price) || 0,
          },
        ],
      });
      toast.show("Facture créée en brouillon.");
      setCreating(false);
      setForm({ client_id: "", label: "", quantity: "1", unit_price: "", due_at: "" });
      invoices.reload();
      summary.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  const issue = async (invoice: InvoiceRow) => {
    try {
      await api.patch(`/invoices/${invoice.id}`, { status: "issued" });
      toast.show("Facture émise.");
      invoices.reload();
      setSelected(null);
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  const recordPayment = async () => {
    if (!selected) return;
    try {
      const response = await api.post<{ status: string }>(`/invoices/${selected.id}/payments`, {
        amount: Number(payment.amount),
        method: payment.method,
        external_reference: payment.external_reference || undefined,
      });
      toast.show(`Paiement enregistré (${statusLabel(response.status)}).`);
      setPayment({ amount: "", method: "cash", external_reference: "" });
      setSelected(null);
      invoices.reload();
      summary.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Facturation et encaissements"
        subtitle="Factures, règlements et suivi du reste à recouvrer. Aucun paiement en ligne n'est activé sans prestataire configuré."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> Nouvelle facture
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-500">Facturé</p>
          <p className="mt-1 text-2xl font-bold">{formatMoney(summary.data?.billed ?? 0)}</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-500">Encaissé</p>
          <p className="mt-1 text-2xl font-bold text-teal-800">{formatMoney(summary.data?.collected ?? 0)}</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-500">Reste à encaisser</p>
          <p className="mt-1 text-2xl font-bold text-rose-700">{formatMoney(summary.data?.outstanding ?? 0)}</p>
        </Card>
      </div>

      {invoices.loading ? (
        <LoadingBlock />
      ) : invoices.error ? (
        <ErrorPanel message={invoices.error} />
      ) : (invoices.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="Aucune facture" description="Les factures émises apparaîtront ici." />
      ) : (
        <ul className="space-y-3">
          {invoices.data!.items.map((invoice) => (
            <li key={invoice.id}>
              <button
                type="button"
                onClick={() => setSelected(invoice)}
                className="w-full rounded-3xl border border-white/70 bg-white/90 p-5 text-left shadow-card transition hover:shadow-float"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {invoice.reference} · {invoice.client_name}
                    </p>
                    <p className="text-xs text-ink-500">
                      Émise le {formatDateTime(invoice.issued_at ?? invoice.created_at)}
                      {invoice.due_at ? ` · échéance ${invoice.due_at}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{formatMoney(invoice.total, invoice.currency)}</p>
                    <p className="text-xs text-ink-500">Réglé : {formatMoney(invoice.amount_paid, invoice.currency)}</p>
                  </div>
                  <StatusPill status={invoice.status} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Facture">
        {selected ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">{selected.reference}</p>
                <p className="text-xs text-ink-500">{selected.client_name}</p>
              </div>
              <StatusPill status={selected.status} />
            </div>
            <dl className="grid gap-2 rounded-2xl bg-aqua-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-ink-500">Total</dt>
                <dd className="font-semibold">{formatMoney(selected.total, selected.currency)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Réglé</dt>
                <dd className="font-semibold">{formatMoney(selected.amount_paid, selected.currency)}</dd>
              </div>
            </dl>

            {selected.status === "draft" ? (
              <Button onClick={() => issue(selected)}>Émettre la facture</Button>
            ) : selected.status === "paid" || selected.status === "void" ? (
              <Alert tone="success">Cette facture est clôturée : aucun paiement supplémentaire n'est possible.</Alert>
            ) : (
              <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-900/5">
                <p className="text-sm font-semibold">Enregistrer un paiement</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <Field label="Montant" required>
                    <Input
                      type="number"
                      min={1}
                      value={payment.amount}
                      onChange={(event) => setPayment({ ...payment, amount: event.target.value })}
                    />
                  </Field>
                  <Field label="Moyen">
                    <Select value={payment.method} onChange={(event) => setPayment({ ...payment, method: event.target.value })}>
                      <option value="cash">Espèces</option>
                      <option value="mobile_money">Mobile money</option>
                      <option value="bank_transfer">Virement</option>
                      <option value="other">Autre</option>
                    </Select>
                  </Field>
                  <Field label="Référence externe">
                    <Input
                      value={payment.external_reference}
                      onChange={(event) => setPayment({ ...payment, external_reference: event.target.value })}
                    />
                  </Field>
                </div>
                <Button className="mt-3" disabled={!payment.amount} onClick={recordPayment}>
                  Enregistrer le paiement
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouvelle facture"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button loading={saving} disabled={!form.client_id || !form.label} onClick={createInvoice}>
              Créer
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Client" required>
            <Select value={form.client_id} onChange={(event) => setForm({ ...form, client_id: event.target.value })}>
              <option value="">Sélectionner un client</option>
              {(clients.data?.items ?? []).map((client) => (
                <option key={client.id} value={client.id}>
                  {client.full_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Libellé" required>
            <Input value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Quantité">
              <Input type="number" min={1} value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} />
            </Field>
            <Field label="Prix unitaire (XOF)">
              <Input type="number" min={0} value={form.unit_price} onChange={(event) => setForm({ ...form, unit_price: event.target.value })} />
            </Field>
            <Field label="Échéance">
              <Input type="date" value={form.due_at} onChange={(event) => setForm({ ...form, due_at: event.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
