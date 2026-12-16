import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import type { PublicConfig, ServiceCategoryPublic, ServicePublic } from "../../lib/types";
import { serviceContent } from "../../lib/serviceContent";
import { Icon } from "../../components/icons";
import { Button, Card } from "../../components/ui";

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
  const content = serviceContent(service.slug);
  const description = service.summary ?? service.description ?? "";

  return (
    <li className="h-full">
      <Link
        to={`/services/${service.slug}`}
        className="group flex h-full items-start gap-4 rounded-3xl border border-white/70 bg-white/95 p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
      >
        <img
          src={content.illustration}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          width={112}
          height={112}
          className="h-16 w-16 shrink-0 rounded-2xl bg-mint-50 object-cover"
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-ink-900">{service.name}</h3>
          {description ? (
            <p className="mt-1 text-sm leading-snug text-ink-600">{description}</p>
          ) : null}
          <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 group-hover:text-teal-800">
            Découvrir <Icon name="chevron" size={15} />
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
    <div>
      <section aria-labelledby="accueil-titre">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 pb-8 pt-8 sm:pt-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-teal-800 shadow-sm">
              <Icon name="pin" size={13} /> Zinder
            </p>

            <h1
              id="accueil-titre"
              className="mt-4 text-3xl font-bold leading-tight text-balance sm:text-4xl lg:text-5xl"
            >
              L'accompagnement de vos proches, <span className="text-teal-700">organisé et suivi</span>.
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-600">
              Personnes âgées, garde-malade non médicale, périnatal, petite enfance, aide à domicile et
              présence de sécurité. Vous demandez, nous planifions, vous suivez.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to={requestPath}>
                <Button size="lg">
                  Demander une prestation <Icon name="arrow" size={18} />
                </Button>
              </Link>
              <a href="#services">
                <Button size="lg" variant="secondary">
                  Voir les services
                </Button>
              </a>
            </div>

            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-600">
              {["Intervenants vérifiés", "Tarifs sur devis", "Suivi en ligne"].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Icon name="check" size={15} className="text-teal-600" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <img
            src="/illustrations/hero-famille.svg"
            alt="Une maison entourée de proches"
            width={520}
            height={400}
            decoding="async"
            className="mx-auto w-full max-w-md rounded-[2rem] shadow-float lg:max-w-none"
          />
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
          <Link to="/services" className="text-sm font-semibold text-teal-700 hover:text-teal-800">
            Tout le catalogue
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
              <li key={step.title} className="rounded-3xl bg-white/90 p-5 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <Icon name={step.icon} size={20} className="text-teal-700" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-ink-900">{step.title}</h3>
                <p className="mt-1 text-sm leading-snug text-ink-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-10 pb-14">
        <div className="rounded-[2rem] bg-gradient-to-br from-teal-700 via-teal-800 to-ink-900 px-6 py-8 text-white shadow-float sm:px-10">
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
  );
}
