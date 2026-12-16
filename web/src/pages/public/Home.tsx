import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import { useSession } from "../../lib/session";
import type { PublicConfig, ServiceCategoryPublic, ServicePublic } from "../../lib/types";
import { serviceContent } from "../../lib/serviceContent";
import { Icon } from "../../components/icons";
import { Button, Card } from "../../components/ui";

const REASONS = [
  {
    title: "Un accompagnement adapté",
    body: "La prestation est construite à partir de votre situation : fréquence, horaires, présence souhaitée et habitudes de la personne.",
    icon: "heart",
  },
  {
    title: "Une organisation professionnelle",
    body: "Chaque demande est instruite, chaque prestation est planifiée, chaque intervenant est affecté à une mission précise.",
    icon: "clipboard",
  },
  {
    title: "Un suivi personnalisé",
    body: "Comptes rendus, changements de statut et incidents remontés : vous savez ce qui a été fait et ce qui reste à faire.",
    icon: "shield",
  },
  {
    title: "Une visibilité sur vos demandes",
    body: "Référence, statut et prochaines étapes sont consultables à tout moment, sans avoir à appeler.",
    icon: "document",
  },
  {
    title: "Un espace client à tout moment",
    body: "Demandes, prestations planifiées, proches, factures et profil réunis dans un espace personnel accessible depuis votre téléphone.",
    icon: "users",
  },
  {
    title: "Des alertes et des rappels",
    body: "Vous êtes prévenu lorsqu'une prestation approche et lorsqu'une échéance de paiement arrive.",
    icon: "bell",
  },
];

const STEPS = [
  { title: "Créer votre compte", body: "Un compte client personnel protège vos informations et vous donne accès à votre espace." },
  { title: "Choisir la prestation", body: "Parcourez les six domaines d'accompagnement et ouvrez la fiche qui correspond à votre besoin." },
  { title: "Envoyer votre demande", body: "Décrivez la situation, la personne concernée, la localité et les horaires souhaités." },
  { title: "Suivre son traitement", body: "Votre demande passe en instruction, puis un devis vous est transmis lorsque le besoin est qualifié." },
  { title: "Recevoir la planification", body: "Après accord sur le devis, la prestation est planifiée et l'intervenant affecté." },
  { title: "Suivre vos prestations", body: "Horaires, comptes rendus, factures et échéances restent accessibles dans votre espace." },
];

function ServiceCard({ service }: { service: ServicePublic }) {
  const content = serviceContent(service.slug);
  const description = service.summary ?? service.description ?? "";

  return (
    <li className="flex h-full flex-col overflow-hidden rounded-3xl border border-white/70 bg-white/95 shadow-card transition hover:-translate-y-0.5 hover:shadow-float">
      <img
        src={content.illustration}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="aspect-[10/7] w-full bg-mint-50 object-cover"
        width={400}
        height={280}
      />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-ink-900">{service.name}</h3>
        {description ? <p className="mt-2 text-sm leading-relaxed text-ink-600">{description}</p> : null}

        <ul className="mt-4 space-y-2 text-sm text-ink-700">
          {content.benefits.slice(0, 3).map((benefit) => (
            <li key={benefit} className="flex items-start gap-2">
              <Icon name="check" size={16} className="mt-0.5 shrink-0 text-teal-600" />
              <span>{benefit}</span>
            </li>
          ))}
        </ul>

        {service.conditions ? (
          <p className="mt-4 rounded-2xl bg-aqua-50 px-3 py-2 text-xs leading-relaxed text-teal-900">
            {service.conditions}
          </p>
        ) : null}

        <div className="mt-auto pt-5">
          <Link
            to={`/services/${service.slug}`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:text-teal-800"
          >
            Découvrir ce service <Icon name="chevron" size={16} />
          </Link>
        </div>
      </div>
    </li>
  );
}

export default function HomePage() {
  const catalog = useApi<{ categories: ServiceCategoryPublic[] }>("/public/catalog");
  const config = useApi<PublicConfig>("/public/config");
  const { status } = useSession();
  const authenticated = status === "authenticated";

  // Les prestations non publiées (drapeau fermé) ne sont pas exposées par l'API.
  const services = (catalog.data?.categories ?? []).flatMap((category) => category.services);

  return (
    <div>
      <section className="relative overflow-hidden" aria-labelledby="accueil-titre">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-10 pt-10 lg:grid-cols-[1.05fr_0.95fr] lg:pb-16 lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-teal-800 shadow-sm">
              <Icon name="pin" size={14} /> Lancement à Zinder
            </p>
            <h1 id="accueil-titre" className="mt-5 text-4xl font-bold leading-tight text-balance sm:text-5xl">
              Le bien-être de vos proches, <span className="text-teal-700">organisé et suivi</span>.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-600 sm:text-lg">
              ZEINANGE met en relation les familles et des intervenants pour l'accompagnement des personnes
              âgées, la garde-malade non médicale, le périnatal, la petite enfance, l'aide à domicile et la
              présence de sécurité au domicile.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={authenticated ? "/demande" : "/inscription"}>
                <Button size="lg">
                  Créer mon compte <Icon name="arrow" size={18} />
                </Button>
              </Link>
              <a href="#services">
                <Button size="lg" variant="secondary">
                  Découvrir nos services
                </Button>
              </a>
            </div>

            <dl className="mt-10 grid max-w-lg grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                { term: "Tarifs", value: "Sur devis" },
                { term: "Intervenants", value: "Vérifiés" },
                { term: "Suivi", value: "Comptes rendus" },
                { term: "Espace", value: "Client dédié" },
              ].map((item) => (
                <div key={item.term} className="rounded-2xl bg-white/80 px-3 py-3 shadow-sm">
                  <dt className="text-xs text-ink-500">{item.term}</dt>
                  <dd className="mt-1 font-semibold text-ink-900">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-turquoise-300/40 via-mint-100 to-white blur-2xl" />
            <img
              src="/illustrations/hero-famille.svg"
              alt="Une maison accueillante entourée de proches"
              width={560}
              height={440}
              decoding="async"
              className="w-full rounded-[2rem] shadow-float"
            />
          </div>
        </div>
      </section>

      <section id="services" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-12" aria-labelledby="services-titre">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Nos prestations</p>
            <h2 id="services-titre" className="mt-2 text-2xl font-bold sm:text-3xl">
              Six domaines d'accompagnement à domicile
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-600">
              Chaque prestation est encadrée : périmètre écrit, intervenant affecté, suivi et compte rendu.
              Les tarifs sont établis sur devis après évaluation du besoin.
            </p>
          </div>
          <Link to="/services" className="text-sm font-semibold text-teal-700 hover:text-teal-800">
            Voir le catalogue complet
          </Link>
        </div>

        {catalog.loading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="h-72 animate-pulse rounded-3xl bg-white/70" />
            ))}
          </div>
        ) : catalog.error ? (
          <Card className="mt-8">
            <p className="text-sm text-rose-700">
              Le catalogue n'a pas pu être chargé. Réessayez dans un instant ou contactez-nous.
            </p>
          </Card>
        ) : services.length === 0 ? (
          <Card className="mt-8">
            <p className="text-sm text-ink-600">
              Le catalogue est en cours de publication. Créez votre compte pour être accompagné dès l'ouverture.
            </p>
            <Link to="/inscription" className="mt-4 inline-block">
              <Button>Créer mon compte</Button>
            </Link>
          </Card>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </ul>
        )}
      </section>

      <section id="presentation" className="scroll-mt-24 bg-white/60 py-14" aria-labelledby="pourquoi-titre">
        <div className="mx-auto w-full max-w-6xl px-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Pourquoi ZEINANGE</p>
          <h2 id="pourquoi-titre" className="mt-2 text-2xl font-bold sm:text-3xl">
            Pourquoi choisir ZEINANGE ?
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {REASONS.map((reason) => (
              <Card key={reason.title} className="h-full">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-aqua-100 text-teal-800">
                  <Icon name={reason.icon} size={22} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink-900">{reason.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{reason.body}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-14" aria-labelledby="etapes-titre">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Comment ça fonctionne</p>
        <h2 id="etapes-titre" className="mt-2 text-2xl font-bold sm:text-3xl">
          De la demande au suivi de la prestation
        </h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-3xl border border-white/70 bg-white/90 p-5 shadow-card">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white">
                  {index + 1}
                </span>
                <h3 className="text-base font-semibold text-ink-900">{step.title}</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-600">{step.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 rounded-2xl bg-mint-50 px-4 py-3 text-xs leading-relaxed text-teal-900">
          Aucune demande n'est considérée comme confirmée avant validation par ZEINANGE et accord sur le devis.
          Aucun paiement n'est demandé en ligne.
        </p>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16">
        <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-700 via-teal-800 to-ink-900 px-6 py-10 text-white shadow-float sm:px-10">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">Rejoignez ZEINANGE</h2>
              <p className="mt-2 max-w-xl text-sm text-white/80">
                Créez votre compte client pour envoyer une demande, suivre son traitement et retrouver vos
                prestations, vos proches et vos factures au même endroit.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to={authenticated ? "/demande" : "/inscription"}>
                <Button size="lg" variant="secondary">
                  Créer mon compte
                </Button>
              </Link>
              {!authenticated ? (
                <Link to="/connexion">
                  <Button size="lg" variant="ghost" className="!text-white hover:bg-white/10">
                    Se connecter
                  </Button>
                </Link>
              ) : null}
              {config.data?.support.phone ? (
                <a href={`tel:${config.data.support.phone}`}>
                  <Button size="lg" variant="ghost" className="!text-white hover:bg-white/10">
                    Appeler ZEINANGE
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
