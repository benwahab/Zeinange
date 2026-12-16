import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, Card, LoadingBlock } from "../../components/ui";
import { Logo } from "../../components/icons";
import { api, errorMessage } from "../../lib/api";
import { useSession } from "../../lib/session";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { refresh, status } = useSession();
  const [state, setState] = useState<"pending" | "done" | "error">("pending");
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("Lien incomplet : le jeton de vérification est absent.");
      return;
    }
    if (started.current) return;
    started.current = true;

    api
      .post("/auth/email/verify/confirm", { token })
      .then(async () => {
        setState("done");
        if (status === "authenticated") await refresh();
      })
      .catch((caught) => {
        setState("error");
        setMessage(errorMessage(caught));
      });
  }, [token, refresh, status]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <Card className="w-full text-center">
        <h1 className="text-2xl font-bold">Vérification de l'adresse e-mail</h1>
        {state === "pending" ? (
          <div className="mt-6">
            <LoadingBlock label="Vérification en cours…" />
          </div>
        ) : state === "done" ? (
          <div className="mt-6 space-y-4">
            <Alert tone="success">Votre adresse e-mail est confirmée.</Alert>
            <p className="text-sm text-ink-500">
              Vous pouvez désormais vous connecter et suivre vos prestations.
            </p>
            <Link to="/connexion" className="inline-block text-sm font-semibold text-teal-700">
              Aller à la connexion
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <Alert tone="error">{message ?? "Lien invalide ou expiré."}</Alert>
            <p className="text-sm text-ink-500">
              Connectez-vous puis demandez un nouvel e-mail de vérification depuis votre profil.
            </p>
            <Link to="/connexion" className="inline-block text-sm font-semibold text-teal-700">
              Aller à la connexion
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}
