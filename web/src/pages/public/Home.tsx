import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import type { PublicConfig, ServiceCategoryPublic, ServicePublic } from "../../lib/types";
import { Icon } from "../../components/icons";
import { serviceIcon } from "../../components/serviceIcons";
import { Button, Card } from "../../components/ui";
import { HeroCarousel, type Slide } from "../../components/HeroCarousel";

const HERO_SLIDES: Slide[] = [
  {
    src: "/illustrations/services-accueil.webp",
    cropIndex: 0,
    alt: "Un fauteuil confortable et une canne, pour l'accompagnement des personnes âgées",
    label: "Accompagnement des personnes âgées",
  },
  {
    src: "/illustrations/services-accueil.webp",
    cropIndex: 1,
    alt: "Une présence au chevet d'une personne malade, garde-malade non médicale",
    label: "Garde-malade non médicale",
  },
  {
    src: "/illustrations/services-accueil.webp",
    cropIndex: 2,
    alt: "Un accompagnement avant et après l'accouchement",
    label: "Accompagnement périnatal",
  },
  {
    src: "/illustrations/services-accueil.webp",
    cropIndex: 3,
    alt: "Du soutien auprès d'une jeune maman et de son nourrisson",
    label: "Maternité et petite enfance",
  },
  {
    src: "/illustrations/services-accueil.webp",
    cropIndex: 4,
    alt: "De l'aide concrète au domicile, pour le quotidien et le bien-être",
    label: "Aide à domicile et bien-être",
  },
  {
    src: "/illustrations/services-accueil.webp",
    cropIndex: 5,
    alt: "Une présence de sécurité au domicile, sur une mission définie",
    label: "Agent de sécurité à domicile",
  },
];

const STEPS = [
  {
    icon: "clipboard",
    title: "Vous décrivez le besoin",
    body: "Prestation, personne concernée, localité et horaires souhaités.",
  },
  {
    icon: "users",
    title: "Nous organisons",
    body: "Devis, intervenant adapté et créneau confirmé.",
  },
  {
    icon: "shield",
    title: "Vous suivez",
    body: "Comptes rendus, factures et rappels dans votre espace.",
  },
];

function ServiceTile({ service }: { service: ServicePublic }) {
  const ServiceIcon = serviceIcon(service.slug);
  const description = service.summary ?? service.description ?? "";

  return (
    <li className="h-full">
      <Link
        to={`/services/${service.slug}`}
        className="group relative flex h-full items-start gap-4 overflow-hidden rounded-3xl border border-white/70 bg-white/95 p-4 shadow-card transition duration-300 ease-out hover:-translate-y-1 hover:border-teal-600/25 hover:shadow-lift motion-reduce:hover:translate-y-0"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-turquoise-400/0 via-turquoise-400/0 to-turquoise-400/20 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-aqua-100 text-teal-800 transition duration-300 group-hover:scale-105 group-hover:bg-teal-700 group-hover:text-white group-hover:shadow-[0_12px_24px_-12px_rgba(13,148,136,0.95)]">
          <ServiceIcon size={32} strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="relative min-w-0 flex-1">
          <h3 className="text-base font-semibold text-ink-900 transition-colors duration-300 group-hover:text-teal-800">
            {service.name}
          </h3>
          {description ? (
            <p className="mt-1 text-sm leading-snug text-ink-600">{description}</p>
          ) : null}
          <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 transition-colors duration-300 group-hover:text-teal-800">
            Découvrir{" "}
            <Icon
              name="chevron"
              size={15}
              className="transition-transform duration-300 group-hover:translate-x-1"
            />
          </span>
        </div>
      </Link>
    </li>
  );
}

export default function HomePage() {
  const catalog = useApi<{ categories: ServiceCategoryPublic[] }>("/public/catalog");
  const config = useApi<PublicConfig>("/public/config");
  // Le formulaire explique lui-même la création de compte aux visiteurs non connectés.
  const requestPath = "/demande";

  const services = (catalog.data?.categories ?? []).flatMap((category) => category.services);

  return (
    <div className="relative">
      <div className="home-mosaic" aria-hidden="true" />
      <div className="relative z-10">
      <section aria-labelledby="accueil-titre">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 pb-8 pt-8 sm:pt-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div>
            <h1
              id="accueil-titre"
              className="reveal text-3xl font-bold leading-tight text-balance sm:text-4xl lg:text-5xl"
            >
              L'accompagnement de vos proches, <span className="text-teal-700">organisé et suivi</span>.
            </h1>

            <p className="reveal mt-4 max-w-xl text-base leading-relaxed text-ink-600" style={{ animationDelay: "80ms" }}>
              Personnes âgées, garde-malade non médicale, périnatal, petite enfance, aide à domicile et
              présence de sécurité. Vous demandez, nous planifions, vous suivez.
            </p>

            <div className="reveal mt-6 flex flex-wrap items-center gap-3" style={{ animationDelay: "160ms" }}>
              <Link to={requestPath}>
                <Button
                  size="lg"
                  className="group/cta hover:-translate-y-0.5 hover:bg-teal-700 hover:shadow-[0_18px_34px_-16px_rgba(13,148,136,1)] active:translate-y-0 motion-reduce:hover:translate-y-0"
                >
                  Demander une prestation{" "}
                  <Icon
                    name="arrow"
                    size={18}
                    className="transition-transform duration-300 group-hover/cta:translate-x-1"
                  />
                </Button>
              </Link>
              <a href="#services">
                <Button
                  size="lg"
                  variant="secondary"
                  className="hover:-translate-y-0.5 hover:border-teal-600/40 hover:bg-white hover:shadow-card active:translate-y-0 motion-reduce:hover:translate-y-0"
                >
                  Voir les services
                </Button>
              </a>
            </div>

            <ul className="reveal mt-6 flex flex-wrap gap-x-2 gap-y-1 text-sm text-ink-600" style={{ animationDelay: "240ms" }}>
              {["Intervenants vérifiés", "Tarifs sur devis", "Suivi en ligne"].map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-1.5 rounded-full px-2 py-1 transition duration-300 hover:bg-white/80 hover:text-ink-900 hover:shadow-card"
                >
                  <Icon name="check" size={15} className="text-teal-600" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="reveal mx-auto w-full max-w-md lg:max-w-none" style={{ animationDelay: "120ms" }}>
            <HeroCarousel slides={HERO_SLIDES} ariaLabel="Nos prestations en images" />
          </div>
        </div>
      </section>

      <section
        id="services"
        className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-10"
        aria-labelledby="services-titre"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="services-titre" className="text-2xl font-bold sm:text-3xl">
            Nos services
          </h2>
          <Link
            to="/services"
            className="group inline-flex items-center gap-1 text-sm font-semibold text-teal-700 transition-colors duration-300 hover:text-teal-800"
          >
            Tout le catalogue
            <Icon
              name="chevron"
              size={15}
              className="transition-transform duration-300 group-hover:translate-x-1"
            />
          </Link>
        </div>

        {catalog.loading ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div key={index} className="h-24 animate-pulse rounded-3xl bg-white/70" />
            ))}
          </div>
        ) : catalog.error ? (
          <Card className="mt-6">
            <p className="text-sm text-rose-700">
              Le catalogue n'a pas pu être chargé. Réessayez dans un instant.
            </p>
          </Card>
        ) : services.length === 0 ? (
          <Card className="mt-6">
            <p className="text-sm text-ink-600">
              Le catalogue est en cours de publication. Créez votre compte pour être accompagné dès
              l'ouverture.
            </p>
            <Link to="/inscription" className="mt-4 inline-block">
              <Button>Créer mon compte</Button>
            </Link>
          </Card>
        ) : (
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <ServiceTile key={service.id} service={service} />
            ))}
          </ul>
        )}
      </section>

      <section className="bg-white/60 py-10" aria-labelledby="etapes-titre">
        <div className="mx-auto w-full max-w-6xl px-4">
          <h2 id="etapes-titre" className="text-2xl font-bold sm:text-3xl">
            Comment ça marche
          </h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="group rounded-3xl bg-white/90 p-5 shadow-card transition duration-300 ease-out hover:-translate-y-1 hover:bg-white hover:shadow-lift motion-reduce:hover:translate-y-0"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white transition duration-300 group-hover:scale-110 group-hover:bg-teal-600">
                    {index + 1}
                  </span>
                  <Icon
                    name={step.icon}
                    size={20}
                    className="text-teal-700 transition-transform duration-300 group-hover:-rotate-6"
                  />
                </div>
                <h3 className="mt-3 text-base font-semibold text-ink-900">{step.title}</h3>
                <p className="mt-1 text-sm leading-snug text-ink-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-10 pb-14">
        <div className="sheen group relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-700 via-teal-800 to-ink-900 px-6 py-8 text-white shadow-float transition-shadow duration-300 hover:shadow-lift sm:px-10">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white">Besoin d'aide à domicile ?</h2>
              <p className="mt-1 max-w-lg text-sm text-white/80">
                Envoyez votre demande en quelques minutes. Aucun paiement en ligne.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to={requestPath}>
                <Button size="lg" variant="secondary">
                  Faire une demande
                </Button>
              </Link>
              {config.data?.support.phone ? (
                <a href={`tel:${config.data.support.phone}`}>
                  <Button size="lg" variant="ghost" className="!text-white hover:bg-white/10">
                    Appeler
                  </Button>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
