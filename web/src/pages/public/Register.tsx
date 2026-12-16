import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Button, Card, Field, Input, Select, useToast } from "../../components/ui";
import { Logo } from "../../components/icons";
import { errorMessage } from "../../lib/api";
import { useSession } from "../../lib/session";
import { useApi } from "../../lib/useApi";
import type { LocationRegion } from "../../lib/types";

export default function RegisterPage() {
  const { register } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextParam = params.get("next");
  const nextQuery = nextParam && nextParam.startsWith("/") ? `?next=${encodeURIComponent(nextParam)}` : "";
  const toast = useToast();
  const locations = useApi<{ regions: LocationRegion[] }>("/public/locations");

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    confirm: "",
    region_id: "reg_zinder",
    locality_id: "loc_zinder",
    address_line: "",
    consent: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const regions = locations.data?.regions ?? [];
  const localities = useMemo(
    () => regions.find((region) => region.id === form.region_id)?.localities ?? [],
    [regions, form.region_id],
  );

  const update = (key: keyof typeof form, value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (form.password !== form.confirm) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    if (form.password.length < 10) {
      setError("Le mot de passe doit contenir au moins 10 caractères, avec lettres et chiffres.");
      return;
    }

    setLoading(true);
    try {
      await register({
        full_name: form.full_name,
        email: form.email.trim().toLowerCase(),
        phone: form.phone,
        password: form.password,
        address_line: form.address_line || undefined,
        locality_id: form.locality_id || undefined,
        consent: true,
      });
      toast.show("Votre compte est créé. Bienvenue chez ZEINANGE.");
      const next = params.get("next");
      navigate(next && next.startsWith("/") ? next : "/espace", { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <Card className="w-full">
        <h1 className="text-2xl font-bold">Créer un compte client</h1>
        <p className="mt-2 text-sm text-ink-500">
          Suivez vos demandes, vos réservations et vos factures dans un espace sécurisé. Un seul compte permet de
          gérer plusieurs proches.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom complet" required htmlFor="full_name">
              <Input
                id="full_name"
                autoComplete="name"
                value={form.full_name}
                onChange={(event) => update("full_name", event.target.value)}
                required
                minLength={2}
              />
            </Field>
            <Field label="Téléphone" required htmlFor="phone">
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+227 …"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                required
                minLength={6}
              />
            </Field>
          </div>

          <Field label="Adresse e-mail" required htmlFor="email">
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
              required
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mot de passe" required hint="10 caractères minimum, lettres et chiffres">
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(event) => update("password", event.target.value)}
                required
                minLength={10}
              />
            </Field>
            <Field label="Confirmer le mot de passe" required>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                value={form.confirm}
                onChange={(event) => update("confirm", event.target.value)}
                required
                minLength={10}
              />
            </Field>
          </div>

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

          <Field label="Adresse (facultatif)" hint="Vous pourrez la préciser lors d'une demande">
            <Input
              id="address_line"
              value={form.address_line}
              onChange={(event) => update("address_line", event.target.value)}
            />
          </Field>

          <label className="flex items-start gap-3 text-sm text-ink-700">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(event) => update("consent", event.target.checked)}
              className="mt-1 h-5 w-5 rounded border-ink-300 text-teal-700 focus:ring-teal-600"
              required
            />
            <span>
              J'accepte les{" "}
              <Link to="/conditions" className="font-semibold text-teal-700">
                conditions d'utilisation
              </Link>{" "}
              et la{" "}
              <Link to="/confidentialite" className="font-semibold text-teal-700">
                politique de confidentialité
              </Link>
              .
            </span>
          </label>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <Button type="submit" size="lg" className="w-full" loading={loading} disabled={!form.consent}>
            Créer mon compte
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-500">
          Vous avez déjà un compte ?{" "}
          <Link to={`/connexion${nextQuery}`} className="font-semibold text-teal-700">
            Se connecter
          </Link>
        </p>
      </Card>
    </div>
  );
}
