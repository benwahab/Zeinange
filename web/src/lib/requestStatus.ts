/**
 * Étapes réelles du workflow des demandes, telles qu'implémentées par l'API.
 * Aucune étape n'est affichée si elle n'existe pas côté serveur.
 */
export const REQUEST_STEPS = ["submitted", "under_review", "quoted", "accepted", "converted"] as const;

const STEP_LABELS: Record<string, string> = {
  submitted: "Reçue",
  under_review: "En instruction",
  quoted: "Devis transmis",
  accepted: "Acceptée",
  converted: "Planifiée",
};

const CLOSED = new Set(["rejected", "cancelled"]);

export function requestStepIndex(status: string): number {
  return REQUEST_STEPS.indexOf(status as (typeof REQUEST_STEPS)[number]);
}

export function requestStepLabel(status: string): string {
  return STEP_LABELS[status] ?? status;
}

export function isClosedRequest(status: string): boolean {
  return CLOSED.has(status);
}

/** Prochaine action attendue, du point de vue du client. */
export function requestNextStep(status: string): string {
  switch (status) {
    case "submitted":
      return "Votre demande est enregistrée. Un conseiller l'examine pour qualifier le besoin.";
    case "under_review":
      return "L'instruction est en cours. Un devis vous sera transmis après évaluation.";
    case "quoted":
      return "Un devis vous a été transmis. Consultez-le et faites-nous savoir si vous l'acceptez.";
    case "accepted":
      return "Devis accepté. La prestation est en cours de planification.";
    case "converted":
      return "La prestation est planifiée : retrouvez les horaires dans « Mes prestations ».";
    case "rejected":
      return "Cette demande n'a pas pu être acceptée. Contactez-nous pour en discuter.";
    case "cancelled":
      return "Cette demande a été annulée.";
    default:
      return "Suivez l'évolution de cette demande dans votre espace.";
  }
}
