import { useState } from "react";
import { useApi } from "../../lib/useApi";
import { api, errorMessage } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import { ErrorPanel } from "../../components/data";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  PageHeader,
  Select,
  StatusPill,
  useToast,
} from "../../components/ui";

interface EmailRow {
  id: string;
  to_email: string;
  subject: string;
  template: string;
  status: "queued" | "sent" | "failed";
  provider: string;
  error: string | null;
  created_at: string;
  sent_at: string | null;
}

const TEMPLATE_LABEL: Record<string, string> = {
  verify_email: "Vérification d'adresse",
  reset_password: "Réinitialisation de mot de passe",
  retry: "Renvoi manuel",
};

export function AdminEmailsPage() {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const outbox = useApi<{ items: EmailRow[]; total: number }>(
    `/admin/email-outbox?page=${page}${status ? `&status=${status}` : ""}`,
    [page, status],
  );
  const features = useApi<{ email_delivery_configured: boolean }>("/admin/settings/features");

  const retry = async (row: EmailRow) => {
    setBusy(row.id);
    try {
      const result = await api.post<{ status: string }>(`/admin/email-outbox/${row.id}/retry`, {});
      toast.show(
        result.status === "sent"
          ? "Message envoyé."
          : "Message conservé en file : l'envoi n'est pas encore configuré.",
        result.status === "sent" ? "success" : "error",
      );
      outbox.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="E-mails transactionnels"
        subtitle="Messages produits par la plateforme : vérification d'adresse et réinitialisation de mot de passe."
      />

      {features.data && !features.data.email_delivery_configured ? (
        <Alert tone="warning" title="Envoi réel non configuré">
          Aucun domaine n'est rattaché à Cloudflare Email et aucune adresse d'expédition n'est renseignée. Les
          messages sont conservés ci-dessous avec le statut « en file » : ils ne partent pas. Une fois le
          domaine vérifié, ajoutez le binding <code>send_email</code> au Worker et renseignez le paramètre
          <code> email_sender_address</code>, puis utilisez « Renvoyer ».
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="max-w-56"
        >
          <option value="">Tous les statuts</option>
          <option value="queued">En file</option>
          <option value="sent">Envoyés</option>
          <option value="failed">Échecs</option>
        </Select>
      </div>

      {outbox.loading ? (
        <LoadingBlock />
      ) : outbox.error ? (
        <ErrorPanel message={outbox.error} />
      ) : (outbox.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title="Aucun message"
          description="Les e-mails apparaissent ici dès qu'une inscription ou une réinitialisation est demandée."
        />
      ) : (
        <ul className="space-y-2">
          {outbox.data!.items.map((row) => (
            <li key={row.id}>
              <Card className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{row.subject}</p>
                    <p className="text-xs text-ink-500">
                      {row.to_email} · {TEMPLATE_LABEL[row.template] ?? row.template} ·{" "}
                      {formatDateTime(row.created_at)}
                    </p>
                    {row.error ? <p className="mt-1 text-xs text-rose-700">{row.error}</p> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={row.status} />
                    {row.status !== "sent" ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={busy === row.id}
                        onClick={() => retry(row)}
                      >
                        Renvoyer
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
