import { useState } from "react";
import { Alert, Button } from "./ui";
import { api, errorMessage } from "../lib/api";
import { useSession } from "../lib/session";

export function EmailVerificationNotice() {
  const { me, refresh } = useSession();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  if (!me || me.email_verified_at) return null;

  const resend = async () => {
    setState("sending");
    setMessage(null);
    try {
      const response = await api.post<{ delivery: string }>("/auth/email/verify/request", {});
      setState("sent");
      setMessage(
        response.delivery === "sent"
          ? "Un nouvel e-mail de vérification vient d'être envoyé."
          : "Demande enregistrée. L'envoi des e-mails n'est pas encore actif : contactez ZEINANGE pour confirmer votre adresse.",
      );
      await refresh();
    } catch (caught) {
      setState("error");
      setMessage(errorMessage(caught));
    }
  };

  return (
    <div className="rounded-2xl border border-turquoise-300/50 bg-mint-50 p-4">
      <p className="text-sm font-semibold text-teal-800">Adresse e-mail non confirmée</p>
      <p className="mt-1 text-sm text-ink-500">
        Confirmez votre adresse pour sécuriser votre compte et recevoir les informations sur vos prestations.
      </p>
      {message ? (
        <div className="mt-3">
          <Alert tone={state === "error" ? "error" : "success"}>{message}</Alert>
        </div>
      ) : null}
      <Button
        variant="secondary"
        className="mt-3"
        onClick={resend}
        loading={state === "sending"}
        disabled={state === "sent"}
      >
        Renvoyer l'e-mail de vérification
      </Button>
    </div>
  );
}
