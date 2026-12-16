import { Link } from "react-router-dom";
import { useApi } from "../../lib/useApi";
import type { PublicConfig, ServiceCategoryPublic } from "../../lib/types";
import { Icon } from "../../components/icons";
import { Button, Card } from "../../components/ui";

const STEPS = [
  {
    title: "Décrivez votre besoin",
    body: "Choisissez la prestation, précisez la personne concernée, la localité et les horaires souhaités.",
    icon: "clipboard",
  },
  {
    title: "Nous échangeons avec vous",
    body: "Un conseiller ZEINANGE vous rappelle pour préciser les besoins et établir un devis.",
    icon: "heart",
  },
  {
    title: "Un intervenant suit la mission",
    body: "La prestation est planifiée, suivie et documentée par compte rendu dans votre espace.",
    icon: "shield",
  },
];

const VALUES = [
  {
    title: "Des prestations non médicales",
    body: "Accompagnement, présence et aide au quotidien. Les actes médicaux restent réservés aux professionnels de santé.",
  },
  {
    title: "Un cadre clair",
    body: "Chaque prestation est définie par écrit avant le démarrage : périmètre, horaires et conditions.",
  },
  {
    title: "Des données protégées",
    body: "Les adresses, consignes et informations de santé sont accessibles uniquement aux personnes habilitées.",
  },
];

export default function HomePage() {
  const catalog = useApi<{ categories: ServiceCategoryPublic[]; security_service_enabled: boolean }>(
    "/public/catalog",
  );
  const config = useApi<PublicConfig>("/public/config");
  // Les catégories sans prestation publiée ne sont pas affichées publiquement.
  const categories = (catalog.data?.categories ?? []).filter((category) => category.services.length > 0);

  return (
    <div>
      <section className="relative overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-10 pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:pb-16 lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-teal-800 shadow-sm">
              <Icon name="pin" size={14} /> Lancement à Zinder
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-tight text-balance sm:text-5xl">
              Prendre soin de vos proches, <span className="text-teal-700">chez eux</span>.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-600 sm:text-lg">
              ZEINANGE accompagne les familles au Niger : présence auprès des personnes âgées, garde-malade non
              médicale, accompagnement périnatal, maternité et petite enfance, aide à domicile et bien-être.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/demande">
                <Button size="lg">
                  Demander une prestation <Icon name="arrow" size={18} />
                </Button>
              </Link>
              <Link to="/services">
                <Button size="lg" variant="secondary">
                  Découvrir les services
                </Button>
              </Link>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-3 text-sm">
              <div className="rounded-2xl bg-white/80 px-3 py-3 shadow-sm">
                <dt className="text-xs text-ink-500">Tarifs</dt>
                <dd className="mt-1 font-semibold text-ink-900">Sur devis</dd>
              </div>
              <div className="rounded-2xl bg-white/80 px-3 py-3 shadow-sm">
                <dt className="text-xs text-ink-500">Intervenants</dt>
                <dd className="mt-1 font-semibold text-ink-900">Vérifiés</dd>
              </div>
              <div className="rounded-2xl bg-white/80 px-3 py-3 shadow-sm">
                <dt className="text-xs text-ink-500">Suivi</dt>
                <dd className="mt-1 font-semibold text-ink-900">Comptes rendus</dd>
              </div>
            </dl>
          </div>

          <div className="relative">
            <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-turquoise-300/40 via-mint-100 to-white blur-2xl" />
            <Card className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-700 text-white">
                  <Icon name="heart" size={22} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink-900">Une demande simple et suivie</p>
                  <p className="text-xs text-ink-500">Sans engagement, réponse par un conseiller</p>
                </div>
              </div>
              <ul className="space-y-3 text-sm text-ink-700">
                {[
                  "Vous choisissez la prestation adaptée",
                  "Vous décrivez le besoin et la localité",
                  "Nous vous rappelons pour un devis",
                  "La mission est planifiée et suivie",
                ].map((item, index) => (
                  <li key={item} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-aqua-100 text-xs font-bold text-teal-800">
                      {index + 1}
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
              <div className="rounded-2xl bg-mint-50 px-4 py-3 text-xs leading-relaxed text-teal-900">
                Aucune demande n'est considérée comme confirmée avant validation par ZEINANGE et accord sur le
                devis.
              </div>
            </Card>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-12" aria-labelledby="domaines">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Nos prestations</p>
            <h2 id="domaines" className="mt-2 text-2xl font-bold sm:text-3xl">
              Des domaines d'accompagnement clairement définis
            </h2>
          </div>
          <Link to="/services" className="text-sm font-semibold text-teal-700 hover:text-teal-800">
            Voir le catalogue complet
          </Link>
        </div>

        {catalog.loading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="h-44 animate-pulse rounded-3xl bg-white/70" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <Card className="mt-8">
            <p className="text-sm text-ink-600">
              Le catalogue est en cours de publication. Vous pouvez déjà nous adresser une demande : un conseiller
              vous répondra.
            </p>
            <Link to="/demande" className="mt-4 inline-block">
              <Button>Demander une prestation</Button>
            </Link>
          </Card>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  to={`/services/${category.services[0]?.slug ?? ""}`}
                  className="group flex h-full flex-col justify-between rounded-3xl border border-white/70 bg-white/90 p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-float"
                >
                  <div>
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-aqua-100 text-teal-800">
                      <Icon name={category.icon === "shield" ? "shield" : "heart"} size={22} />
                    </span>
                    <h3 className="mt-4 text-lg font-semibold">{category.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-600">{category.description}</p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
                    En savoir plus <Icon name="chevron" size={16} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-white/60 py-14" aria-labelledby="etapes">
        <div className="mx-auto w-full max-w-6xl px-4">
          <h2 id="etapes" className="text-2xl font-bold sm:text-3xl">
            Comment ça se passe
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <Card key={step.title} className="h-full">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-700 text-white">
                    <Icon name={step.icon} size={20} />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-widest text-teal-700">
                    Étape {index + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{step.body}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-14" aria-labelledby="engagements">
        <h2 id="engagements" className="text-2xl font-bold sm:text-3xl">
          Nos engagements
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {VALUES.map((value) => (
            <Card key={value.title}>
              <h3 className="text-base font-semibold text-teal-800">{value.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{value.body}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16">
        <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-700 via-teal-800 to-ink-900 px-6 py-10 text-white shadow-float sm:px-10">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">Un proche à accompagner ?</h2>
              <p className="mt-2 max-w-xl text-sm text-white/80">
                Décrivez votre situation : nous revenons vers vous pour définir la prestation adaptée. Les tarifs
                sont établis sur devis, sans frais cachés.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/demande">
                <Button size="lg" className="bg-white text-teal-800 hover:bg-aqua-100">
                  Demander une prestation
                </Button>
              </Link>
              {config.data?.support.phone ? (
                <a href={`tel:${config.data.support.phone}`}>
                  <Button size="lg" variant="ghost" className="text-white hover:bg-white/10">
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
