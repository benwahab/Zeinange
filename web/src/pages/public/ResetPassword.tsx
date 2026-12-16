import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Button, Card, Field, Input, useToast } from "../../components/ui";
import { Logo } from "../../components/icons";
import { api, errorMessage } from "../../lib/api";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      await api.post("/auth/password/reset", { token, new_password: password });
      toast.show("Mot de passe modifié. Connectez-vous.");
      navigate("/connexion", { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <Card className="w-full">
        <h1 className="text-2xl font-bold">Nouveau mot de passe</h1>
        <p className="mt-2 text-sm text-ink-500">
          Choisissez un mot de passe d'au moins 10 caractères, avec majuscule, minuscule et chiffre.
        </p>

        {!token ? (
          <div className="mt-6 space-y-4">
            <Alert tone="error">Lien incomplet : le jeton de réinitialisation est absent.</Alert>
            <Link to="/mot-de-passe-oublie" className="text-sm font-semibold text-teal-700">
              Demander un nouveau lien
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Nouveau mot de passe" required htmlFor="password">
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </Field>
            <Field label="Confirmer le mot de passe" required htmlFor="confirmation">
              <Input
                id="confirmation"
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                required
              />
            </Field>
            {error ? <Alert tone="error">{error}</Alert> : null}
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Enregistrer le mot de passe
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
