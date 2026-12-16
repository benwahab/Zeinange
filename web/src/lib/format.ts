export function formatMoney(amount: number | null | undefined, currency = "XOF"): string {
  if (amount === null || amount === undefined) return "Sur devis";
  const formatted = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(amount);
  return `${formatted} ${currency}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(date);
}

export function toDateTimeLocal(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const STATUS_LABELS: Record<string, string> = {
  submitted: "Reçue",
  under_review: "En cours d'instruction",
  quoted: "Devis transmis",
  accepted: "Acceptée",
  converted: "Convertie en réservation",
  rejected: "Refusée",
  cancelled: "Annulée",
  draft: "Brouillon",
  sent: "Envoyé",
  expired: "Expiré",
  pending: "En attente",
  confirmed: "Confirmée",
  assigned: "Affectée",
  in_progress: "En cours",
  completed: "Terminée",
  no_show: "Absence",
  proposed: "Proposée",
  declined: "Déclinée",
  scheduled: "Planifiée",
  aborted: "Interrompue",
  open: "Ouvert",
  escalated: "Escaladé",
  resolved: "Résolu",
  in_review: "En cours de traitement",
  closed: "Clos",
  active: "Actif",
  inactive: "Inactif",
  suspended: "Suspendu",
  disabled: "Désactivé",
  invited: "Invitation",
  verified: "Vérifié",
  paid: "Payée",
  issued: "Émise",
  partially_paid: "Partiellement payée",
  void: "Annulée",
  unread: "Non lue",
  read: "Lue",
  archived: "Archivée",
  low: "Faible",
  medium: "Moyenne",
  high: "Élevée",
  critical: "Critique",
};

export function statusLabel(status: string | null | undefined): string {
  if (!status) return "—";
  return STATUS_LABELS[status] ?? status;
}

export const STATUS_TONES: Record<string, string> = {
  submitted: "bg-aqua-100 text-teal-800",
  under_review: "bg-amber-50 text-amber-800",
  quoted: "bg-sky-50 text-sky-800",
  accepted: "bg-emerald-50 text-emerald-800",
  converted: "bg-emerald-100 text-emerald-900",
  rejected: "bg-rose-50 text-rose-800",
  cancelled: "bg-ink-900/5 text-ink-700",
  pending: "bg-amber-50 text-amber-800",
  confirmed: "bg-sky-50 text-sky-800",
  assigned: "bg-turquoise-400/15 text-teal-800",
  in_progress: "bg-turquoise-400/25 text-teal-900",
  completed: "bg-emerald-50 text-emerald-800",
  proposed: "bg-amber-50 text-amber-800",
  declined: "bg-rose-50 text-rose-800",
  scheduled: "bg-aqua-100 text-teal-800",
  aborted: "bg-ink-900/5 text-ink-700",
  open: "bg-amber-50 text-amber-800",
  escalated: "bg-rose-50 text-rose-800",
  resolved: "bg-emerald-50 text-emerald-800",
  verified: "bg-emerald-50 text-emerald-800",
  paid: "bg-emerald-50 text-emerald-800",
  issued: "bg-sky-50 text-sky-800",
  partially_paid: "bg-amber-50 text-amber-800",
  void: "bg-ink-900/5 text-ink-700",
};

export function statusTone(status: string | null | undefined): string {
  if (!status) return "bg-ink-900/5 text-ink-700";
  return STATUS_TONES[status] ?? "bg-aqua-100 text-teal-800";
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
