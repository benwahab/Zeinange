import { Link, useParams } from "react-router-dom";
import { Alert, Button, Card, LoadingBlock, PageHeader } from "../../components/ui";
import { Icon } from "../../components/icons";
import { useApi } from "../../lib/useApi";
import type { ServicePublic } from "../../lib/types";

export default function ServiceDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, loading, error } = useApi<{ service: ServicePublic }>(
    slug ? `/public/catalog/${slug}` : null,
  );
  const service = data?.service;

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <LoadingBlock label="Chargement de la prestation…" />
      </div>
    );
  }

  if (error || !service) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <Card>
          <h1 className="text-xl font-bold">Prestation indisponible</h1>
          <p className="mt-2 text-sm text-ink-600">
            Cette prestation n'est pas publiée actuellement. Consultez le catalogue pour découvrir les
            prestations disponibles.
          </p>
          <Link to="/services" className="mt-5 inline-block">
            <Button variant="secondary">Retour au catalogue</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <nav aria-label="Fil d'Ariane" className="text-xs text-ink-500">
        <Link to="/services" className="hover:text-teal-700">
          Catalogue
        </Link>
        <span className="px-2">/</span>
        <span>{service.category_name}</span>
      </nav>

      <div className="mt-4">
        <PageHeader
          eyebrow={service.category_name ?? "Prestation"}
          title={service.name}
          subtitle={service.summary ?? undefined}
          actions={
            <Link to={`/demande?service=${service.slug}`}>
              <Button size="lg">
                Demander cette prestation <Icon name="arrow" size={18} />
              </Button>
            </Link>
          }
        />
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-[1.4fr_0.6fr]">
        <Card>
          <h2 className="text-lg font-semibold">La prestation</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-700">{service.description}</p>

          {service.requirements ? (
            <>
              <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-teal-800">
                Conditions de réalisation
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-700">{service.requirements}</p>
            </>
          ) : null}

          {service.conditions ? (
            <>
              <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-teal-800">Modalités</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-700">{service.conditions}</p>
            </>
          ) : null}
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">En bref</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-ink-500">Tarification</dt>
                <dd className="font-semibold">
                  {service.price_mode === "fixed" && service.price_amount !== null
                    ? `${new Intl.NumberFormat("fr-FR").format(service.price_amount)} ${service.currency}`
                    : "Sur devis après évaluation"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Zones couvertes</dt>
                <dd className="font-medium text-ink-800">{service.coverage_notes ?? "À confirmer avec ZEINANGE"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Durée</dt>
                <dd className="font-medium text-ink-800">
                  {service.duration_minutes
                    ? `${service.duration_minutes} minutes (indicatif)`
                    : "Définie avec vous"}
                </dd>
              </div>
            </dl>
          </Card>

          {service.requires_regulatory_approval ? (
            <Alert tone="warning" title="Service soumis à vérification">
              L'ouverture commerciale de cette prestation dépend de la vérification des autorisations et
              obligations réglementaires applicables. Elle peut être temporairement indisponible à la commande.
            </Alert>
          ) : null}
        </div>
      </div>
    </div>
  );
}
