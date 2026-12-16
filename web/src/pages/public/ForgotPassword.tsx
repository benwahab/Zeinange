import { useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Card, Field, Input } from "../../components/ui";
import { Logo } from "../../components/icons";
import { api, errorMessage } from "../../lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.post("/auth/password/forgot", { email: email.trim().toLowerCase() });
      setSent(true);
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
        <h1 className="text-2xl font-bold">Mot de passe oublié</h1>
        <p className="mt-2 text-sm text-ink-500">
          Indiquez l'adresse e-mail de votre compte. Un lien de réinitialisation valable une heure vous sera
          envoyé.
        </p>

        {sent ? (
          <div className="mt-6 space-y-4">
            <Alert tone="success">
              Si un compte existe avec cette adresse, un lien de réinitialisation vient d'être préparé.
            </Alert>
            <p className="text-sm text-ink-500">
              Aucun e-mail reçu ? Vérifiez le dossier indésirable. L'envoi des e-mails dépend de la
              configuration du service ; contactez ZEINANGE si le lien n'arrive pas.
            </p>
            <Link to="/connexion" className="text-sm font-semibold text-teal-700">
              Retour à la connexion
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Adresse e-mail" required htmlFor="email">
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>
            {error ? <Alert tone="error">{error}</Alert> : null}
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Envoyer le lien
            </Button>
            <p className="text-center text-sm text-ink-500">
              <Link to="/connexion" className="font-semibold text-teal-700">
                Revenir à la connexion
              </Link>
            </p>
          </form>
        )}
      </Card>
    </div>
  );
}
