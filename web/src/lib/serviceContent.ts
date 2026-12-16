/**
 * Contenu éditorial des prestations publiées.
 *
 * Ce fichier ne contient que des éléments vérifiables sur la nature du service : aucun tarif,
 * aucune certification, aucun agrément et aucun engagement de résultat. Les modalités réelles
 * proviennent du catalogue en base (`conditions`, `requirements`, `coverage_notes`).
 */

export interface ServiceContent {
  illustration: string;
  benefits: string[];
  note?: string;
}

const GENERIC: ServiceContent = {
  illustration: "/illustrations/personnes-agees.svg",
  benefits: [
    "Une prestation définie par écrit avant le démarrage",
    "Un intervenant unique autant que possible",
    "Un compte rendu après chaque passage",
  ],
};

export const SERVICE_CONTENT: Record<string, ServiceContent> = {
  "accompagnement-personnes-agees": {
    illustration: "/illustrations/personnes-agees.svg",
    benefits: [
      "Présence régulière au domicile, à la fréquence convenue",
      "Aide aux gestes du quotidien et à la mobilité",
      "Compagnie, conversation et sorties accompagnées",
      "Compte rendu transmis à la famille après la visite",
    ],
  },
  "garde-malade": {
    illustration: "/illustrations/garde-malade.svg",
    benefits: [
      "Présence de jour ou de nuit selon le besoin",
      "Aide non médicale : repas, hydratation, confort, mobilisation douce",
      "Relais pour la famille et veille sur les habitudes de la personne",
      "Signalement immédiat de tout changement préoccupant",
    ],
    note: "Aucun acte médical ni paramédical n'est réalisé : ces actes relèvent des professionnels de santé.",
  },
  "accompagnement-perinatal": {
    illustration: "/illustrations/accompagnement-perinatal.svg",
    benefits: [
      "Écoute et préparation avant et après la naissance",
      "Aide pratique à domicile : organisation, repos, repas",
      "Soutien au quotidien pour la future ou jeune maman",
      "Orientation vers les professionnels de santé lorsque nécessaire",
    ],
    note: "L'accompagnement reste non médical et ne remplace pas le suivi de grossesse.",
  },
  "maternite-petite-enfance": {
    illustration: "/illustrations/maternite-petite-enfance.svg",
    benefits: [
      "Soutien aux jeunes mamans à domicile",
      "Aide aux soins courants du nourrisson, sans acte médical",
      "Organisation du quotidien et préservation du repos de la mère",
      "Présence rassurante pour la famille",
    ],
    note: "Le suivi médical du nourrisson reste assuré par les professionnels de santé.",
  },
  "aide-domicile-bien-etre": {
    illustration: "/illustrations/aide-domicile.svg",
    benefits: [
      "Entretien courant du logement",
      "Préparation des repas et aide aux courses",
      "Présence et conversation au domicile",
      "Respect des habitudes et de l'intimité de la personne",
    ],
  },
  "agent-securite-domicile": {
    illustration: "/illustrations/securite-domicile.svg",
    benefits: [
      "Présence de surveillance selon une mission écrite",
      "Consignes d'accès et de sécurité définies avec le client",
      "Prise et fin de service horodatées",
      "Compte rendu de mission et escalade des incidents",
    ],
    note: "Service soumis à vérification des autorisations et obligations réglementaires applicables.",
  },
};

export function serviceContent(slug: string | null | undefined): ServiceContent {
  if (!slug) return GENERIC;
  return SERVICE_CONTENT[slug] ?? GENERIC;
}
