import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { NotificationRow } from "../lib/types";
import { Card, EmptyState, Spinner } from "./ui";

export function Pagination({
  page,
  total,
  pageSize,
  onChange,
}: {
  page: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-ink-600">
      <span>
        Page {page} sur {pages} — {total} résultat{total > 1 ? "s" : ""}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="rounded-full bg-white px-3 py-1.5 font-medium shadow-sm disabled:opacity-40"
        >
          Précédent
        </button>
        <button
          type="button"
          onClick={() => onChange(Math.min(pages, page + 1))}
          disabled={page >= pages}
          className="rounded-full bg-white px-3 py-1.5 font-medium shadow-sm disabled:opacity-40"
        >
          Suivant
        </button>
      </div>
    </div>
  );
}

export function NotificationPanel({ variant = "light" }: { variant?: "light" | "plain" }) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ items: NotificationRow[] }>("/notifications")
      .then((response) => {
        if (!cancelled) setItems(response.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const markAll = async () => {
    await api.post("/notifications/read-all");
    setItems((current) =>
      current.map((item) => ({ ...item, status: "read" })),
    );
  };

  const content = loading ? (
    <div className="flex items-center gap-2 text-sm text-ink-500">
      <Spinner size={16} /> Chargement…
    </div>
  ) : items.length === 0 ? (
    <p className="text-sm text-ink-500">Aucune notification pour le moment.</p>
  ) : (
    <ul className="space-y-2">
      {items.slice(0, 8).map((item) => (
        <li
          key={item.id}
          className={`rounded-2xl px-4 py-3 text-sm ${
            item.status === "unread" ? "bg-aqua-50" : "bg-white/60"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <p className={`font-medium ${item.status === "unread" ? "text-ink-900" : "text-ink-700"}`}>
              {item.title}
            </p>
            <span className="whitespace-nowrap text-[11px] text-ink-400">{formatDateTime(item.created_at)}</span>
          </div>
          {item.body ? <p className="mt-1 text-xs text-ink-600">{item.body}</p> : null}
        </li>
      ))}
    </ul>
  );

  if (variant === "plain") {
    return (
      <div id="notifications">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Notifications</h2>
          {items.some((item) => item.status === "unread") ? (
            <button type="button" onClick={markAll} className="text-xs font-semibold text-teal-700">
              Tout marquer comme lu
            </button>
          ) : null}
        </div>
        {content}
      </div>
    );
  }

  return (
    <Card className="h-full">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Notifications</h2>
        {items.some((item) => item.status === "unread") ? (
          <button type="button" onClick={markAll} className="text-xs font-semibold text-teal-700">
            Tout marquer comme lu
          </button>
        ) : null}
      </div>
      {content}
    </Card>
  );
}

export function ErrorPanel({ message }: { message: string }) {
  return (
    <Card>
      <p className="text-sm font-semibold text-rose-700">Une erreur est survenue</p>
      <p className="mt-1 text-sm text-ink-600">{message}</p>
    </Card>
  );
}

export function NoAccess({ message }: { message?: string }) {
  return (
    <EmptyState
      title="Fonctionnalité non ouverte à votre profil"
      description={message ?? "Votre rôle ne dispose pas des permissions nécessaires pour cette page."}
    />
  );
}
