import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, Button, Card, Field, Input, PageHeader, Select, Textarea, useToast } from "../../components/ui";
import { Icon } from "../../components/icons";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useSession } from "../../lib/session";
import type { LocationRegion, ServiceCategoryPublic } from "../../lib/types";

interface SubmissionResult {
  id: string;
  reference: string;
}

interface Beneficiary {
  id: string;
  full_name: string;
  relationship: string | null;
}

/**
 * Demande de prestation réservée aux clients authentifiés.
 * L'API rattache la demande au dossier du compte connecté : aucun identifiant client n'est transmis.
 */
export default function RequestPage() {
  const [params] = useSearchParams();
  const toast = useToast();
  const { status, me } = useSession();
  const authenticated = status === "authenticated";
  const catalog = useApi<{ categories: ServiceCategoryPublic[] }>(authenticated ? "/public/catalog" : null);
  const locations = useApi<{ regions: LocationRegion[] }>(authenticated ? "/public/locations" : null);
  const beneficiaries = useApi<{ items: Beneficiary[] }>(authenticated ? "/beneficiaries" : null);

  const services = useMemo(
    () => (catalog.data?.categories ?? []).flatMap((category) => category.services),
    [catalog.data],
  );

  const [form, setForm] = useState({
    service_slug: params.get("service") ?? "",
    beneficiary_id: "",
    beneficiary_name: "",
    contact_name: "",
    contact_phone: "",
    contact_email: "",
    region_id: "reg_zinder",
    locality_id: "loc_zinder",
    address_line: "",
    preferred_start_at: "",
    frequency: "",
    details: "",
    consent: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmissionResult | null>(null);

  useEffect(() => {
    if (!form.service_slug && services.length > 0) {
      setForm((current) => ({ ...current, service_slug: services[0]!.slug }));
    }
  }, [services, form.service_slug]);

  // Les coordonnées du compte sont proposées par défaut ; le serveur les utilise de toute façon.
  useEffect(() => {
    if (!me) return;
    setForm((current) => ({
      ...current,
      contact_name: current.contact_name || me.user.full_name,
      contact_phone: current.contact_phone || (me.user.phone ?? ""),
      contact_email: current.contact_email || me.user.email,
    }));
  }, [me]);

  const regions = locations.data?.regions ?? [];
  const localities = regions.find((region) => region.id === form.region_id)?.localities ?? [];

  const update = (key: keyof typeof form, value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const selected = services.find((service) => service.slug === form.service_slug);
      if (!selected) {
        setError("Choisissez une prestation dans la liste.");
        return;
      }
      const response = await api.post<SubmissionResult>("/requests", {
        service_id: selected.id,
        beneficiary_id: form.beneficiary_id || undefined,
        beneficiary_name: form.beneficiary_id ? undefined : form.beneficiary_name || undefined,
        contact_name: form.contact_name,
        contact_phone: form.contact_phone,
        contact_email: form.contact_email || undefined,
        locality_id: form.locality_id || undefined,
        address_line: form.address_line || undefined,
        preferred_start_at: form.preferred_start_at || undefined,
        frequency: form.frequency || undefined,
        details: form.details || undefined,
      });
      setResult(response);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (caught) {
      const message = errorMessage(caught);
      setError(message);
      toast.show(message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!authenticated) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-12">
        <Card className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-aqua-100 text-teal-800">
            <Icon name="users" size={26} />
          </span>
          <h1 className="mt-4 text-2xl font-bold">Un compte est nécessaire</h1>
          <p className="mt-2 text-sm text-ink-600">
            Pour envoyer une demande et suivre son traitement, créez votre compte client ou connectez-vous.
            Vous reviendrez directement sur le formulaire, prestation déjà sélectionnée.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to={`/inscription?next=${encodeURIComponent(`/demande?service=${form.service_slug}`)}`}>
              <Button>Créer mon compte</Button>
            </Link>
            <Link to={`/connexion?next=${encodeURIComponent(`/demande?service=${form.service_slug}`)}`}>
              <Button variant="secondary">Se connecter</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (result) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-12">
        <Card className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <Icon name="check" size={28} />
          </span>
          <h1 className="mt-4 text-2xl font-bold">Demande enregistrée</h1>
          <p className="mt-2 text-sm text-ink-600">
            Votre demande est rattachée à votre compte. Un conseiller l'examine et vous contacte pour préciser
            le besoin et établir un devis.
          </p>
          <div className="mx-auto mt-5 w-fit rounded-2xl bg-aqua-50 px-5 py-3">
            <p className="text-xs uppercase tracking-wide text-ink-500">Référence</p>
            <p className="text-lg font-bold tracking-wide text-teal-800">{result.reference}</p>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to="/espace/demandes">
              <Button>Suivre ma demande</Button>
            </Link>
            <Link to="/demande">
              <Button variant="secondary">Nouvelle demande</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <PageHeader
        eyebrow="Demande"
        title="Demander une prestation"
        subtitle="Votre demande est enregistrée dans votre espace client. Aucun paiement n'est demandé en ligne : les tarifs sont établis sur devis."
      />

      <form onSubmit={submit} className="mt-8 space-y-6">
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Prestation souhaitée</h2>

          <Field label="Prestation" required htmlFor="service_slug">
            <Select
              id="service_slug"
              value={form.service_slug}
              onChange={(event) => update("service_slug", event.target.value)}
              required
            >
              <option value="">Sélectionnez une prestation</option>
              {services.map((service) => (
                <option key={service.id} value={service.slug}>
                  {service.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Personne concernée"
            hint="Vous pouvez choisir un proche déjà enregistré ou indiquer un nom"
            htmlFor="beneficiary_id"
          >
            <Select
              id="beneficiary_id"
              value={form.beneficiary_id}
              onChange={(event) => update("beneficiary_id", event.target.value)}
            >
              <option value="">Moi-même ou une personne non enregistrée</option>
              {(beneficiaries.data?.items ?? []).map((beneficiary) => (
                <option key={beneficiary.id} value={beneficiary.id}>
                  {beneficiary.full_name}
                  {beneficiary.relationship ? ` — ${beneficiary.relationship}` : ""}
                </option>
              ))}
            </Select>
          </Field>

          {!form.beneficiary_id ? (
            <Field label="Nom de la personne concernée" hint="Facultatif" htmlFor="beneficiary_name">
              <Input
                id="beneficiary_name"
                value={form.beneficiary_name}
                onChange={(event) => update("beneficiary_name", event.target.value)}
                placeholder="Si la prestation ne vous concerne pas directement"
              />
            </Field>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom du demandeur" required htmlFor="contact_name">
              <Input
                id="contact_name"
                value={form.contact_name}
                onChange={(event) => update("contact_name", event.target.value)}
                autoComplete="name"
                required
                minLength={2}
              />
            </Field>
            <Field label="Téléphone" required hint="Un numéro joignable" htmlFor="contact_phone">
              <Input
                id="contact_phone"
                type="tel"
                value={form.contact_phone}
                onChange={(event) => update("contact_phone", event.target.value)}
                autoComplete="tel"
                placeholder="+227 …"
                required
                minLength={6}
              />
            </Field>
          </div>

          <Field label="E-mail" hint="Facultatif" htmlFor="contact_email">
            <Input
              id="contact_email"
              type="email"
              value={form.contact_email}
              onChange={(event) => update("contact_email", event.target.value)}
              autoComplete="email"
            />
          </Field>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Lieu et horaires</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Région" htmlFor="region_id">
              <Select
                id="region_id"
                value={form.region_id}
                onChange={(event) => {
                  const region = regions.find((item) => item.id === event.target.value);
                  setForm((current) => ({
                    ...current,
                    region_id: event.target.value,
                    locality_id: region?.localities[0]?.id ?? "",
                  }));
                }}
              >
                {regions.map((region) => (
                  <option key={region.id} value={region.id}>
                    {region.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Localité" htmlFor="locality_id">
              <Select
                id="locality_id"
                value={form.locality_id}
                onChange={(event) => update("locality_id", event.target.value)}
              >
                {localities.map((locality) => (
                  <option key={locality.id} value={locality.id}>
                    {locality.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field
            label="Adresse du domicile"
            hint="Utilisée pour organiser la prestation, jamais publiée"
            htmlFor="address_line"
          >
            <Input
              id="address_line"
              value={form.address_line}
              onChange={(event) => update("address_line", event.target.value)}
              placeholder="Quartier, rue, repère"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Début souhaité" hint="Date et heure approximatives" htmlFor="preferred_start_at">
              <Input
                id="preferred_start_at"
                type="datetime-local"
                value={form.preferred_start_at}
                onChange={(event) => update("preferred_start_at", event.target.value)}
              />
            </Field>
            <Field label="Fréquence" hint="Ex. : 3 fois par semaine" htmlFor="frequency">
              <Input
                id="frequency"
                value={form.frequency}
                onChange={(event) => update("frequency", event.target.value)}
              />
            </Field>
          </div>

          <Field label="Précisions sur le besoin" htmlFor="details">
            <Textarea
              id="details"
              value={form.details}
              onChange={(event) => update("details", event.target.value)}
              placeholder="Situation, habitudes, contraintes particulières…"
              maxLength={2000}
            />
          </Field>
        </Card>

        <Card className="space-y-4">
          <label className="flex items-start gap-3 text-sm text-ink-700">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(event) => update("consent", event.target.checked)}
              className="mt-1 h-5 w-5 rounded border-ink-300 text-teal-700 focus:ring-teal-600"
              required
            />
            <span>
              J'accepte que ZEINANGE utilise ces informations pour traiter ma demande et me contacter. Les
              données de santé éventuellement transmises sont traitées de façon confidentielle.{" "}
              <Link to="/confidentialite" className="font-semibold text-teal-700">
                Politique de confidentialité
              </Link>
            </span>
          </label>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={submitting} disabled={!form.consent}>
              Envoyer ma demande
            </Button>
            <span className="text-xs text-ink-500">Les champs marqués d'un astérisque sont obligatoires.</span>
          </div>
        </Card>
      </form>
    </div>
  );
}
