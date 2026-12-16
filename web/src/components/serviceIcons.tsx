import {
  Baby,
  HeartPulse,
  HouseHeart,
  PersonStanding,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

const SERVICE_ICONS: Record<string, LucideIcon> = {
  "accompagnement-personnes-agees": PersonStanding,
  "garde-malade": Stethoscope,
  "accompagnement-perinatal": HeartPulse,
  "maternite-petite-enfance": Baby,
  "aide-domicile-bien-etre": HouseHeart,
  "agent-securite-domicile": ShieldCheck,
};

export function serviceIcon(slug: string): LucideIcon {
  return SERVICE_ICONS[slug] ?? Sparkles;
}
