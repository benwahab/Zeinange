import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Button, Card, Field, Input, useToast } from "../../components/ui";
import { Logo } from "../../components/icons";
import { errorMessage } from "../../lib/api";
import { homePath, useSession } from "../../lib/session";

export default function LoginPage() {
  const { login } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextParam = params.get("next");
  const nextQuery = nextParam && nextParam.startsWith("/") ? `?next=${encodeURIComponent(nextParam)}` : "";
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const me = await login(email.trim().toLowerCase(), password);
      toast.show(`Bienvenue ${me.user.full_name.split(" ")[0]}`);
      const next = params.get("next");
      navigate(next && next.startsWith("/") ? next : homePath(me), { replace: true });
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
        <h1 className="text-2xl font-bold">Se connecter</h1>
        <p className="mt-2 text-sm text-ink-500">
          Accédez à votre espace client, intervenant ou administration.
        </p>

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
          <Field label="Mot de passe" required htmlFor="password">
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>

          <div className="text-right">
            <Link to="/mot-de-passe-oublie" className="text-sm font-semibold text-teal-700">
              Mot de passe oublié ?
            </Link>
          </div>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Se connecter
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-500">
          Pas encore de compte client ?{" "}
          <Link to={`/inscription${nextQuery}`} className="font-semibold text-teal-700">
            Créer un compte
          </Link>
        </p>
      </Card>

      <p className="mt-6 text-center text-xs text-ink-500">
        Les comptes intervenants et administratifs sont créés par ZEINANGE. Un mot de passe temporaire vous est
        remis à la création, à changer dès la première connexion.
      </p>
    </div>
  );
}
