import { Link } from "react-router-dom";
import { useState } from "react";
import { Card, EmptyState, LoadingBlock, PageHeader, StatusPill } from "../../components/ui";
import { Icon } from "../../components/icons";
import { useApi } from "../../lib/useApi";
import type { ServiceCategoryPublic } from "../../lib/types";

export default function ServicesPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const catalog = useApi<{ categories: ServiceCategoryPublic[] }>("/public/catalog");
  const categories = catalog.data?.categories ?? [];

  const term = query.trim().toLowerCase();
  const visible = categories
    .filter((item) => category === "all" || item.id === category)
    .map((item) => ({
      ...item,
      services: item.services.filter(
        (service) =>
          !term ||
          service.name.toLowerCase().includes(term) ||
          (service.summary ?? "").toLowerCase().includes(term) ||
          (item.name ?? "").toLowerCase().includes(term),
      ),
    }))
    .filter((item) => item.services.length > 0);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <PageHeader
        eyebrow="Catalogue"
        title="Nos prestations d'accompagnement"
        subtitle="Chaque prestation est cadrée avec vous avant son démarrage. Les tarifs sont établis sur devis, après évaluation des besoins."
      />

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-300">
            <Icon name="services" size={18} />
          </span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher une prestation"
            aria-label="Rechercher une prestation"
            className="w-full rounded-full border border-white/70 bg-white/90 py-3 pl-11 pr-4 text-sm shadow-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${
              category === "all" ? "bg-teal-700 text-white" : "bg-white text-ink-700 shadow-sm"
            }`}
          >
            Toutes
          </button>
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${
                category === item.id ? "bg-teal-700 text-white" : "bg-white text-ink-700 shadow-sm"
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8">
        {catalog.loading ? (
          <LoadingBlock label="Chargement du catalogue…" />
        ) : catalog.error ? (
          <Card>
            <p className="text-sm text-rose-700">{catalog.error}</p>
          </Card>
        ) : visible.length === 0 ? (
          <EmptyState
            title="Aucune prestation ne correspond à votre recherche"
            description="Essayez un autre mot-clé ou consultez toutes les catégories."
          />
        ) : (
          <div className="space-y-10">
            {visible.map((item) => (
              <section key={item.id} aria-labelledby={`cat-${item.id}`}>
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-aqua-100 text-teal-800">
                    <Icon name="heart" size={20} />
                  </span>
                  <h2 id={`cat-${item.id}`} className="text-xl font-bold">
                    {item.name}
                  </h2>
                </div>
                <p className="mt-2 max-w-3xl text-sm text-ink-600">{item.description}</p>
                <ul className="mt-4 grid gap-4 md:grid-cols-2">
                  {item.services.map((service) => (
                    <li key={service.id}>
                      <Card className="flex h-full flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-base font-semibold">{service.name}</h3>
                            <StatusPill status={service.price_mode === "fixed" ? "active" : "quoted"} />
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-ink-600">{service.summary}</p>
                          {service.coverage_notes ? (
                            <p className="mt-3 text-xs text-ink-500">{service.coverage_notes}</p>
                          ) : null}
                        </div>
                        <div className="mt-4 flex items-center justify-between">
                          <span className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                            {service.price_mode === "fixed" && service.price_amount !== null
                              ? `${new Intl.NumberFormat("fr-FR").format(service.price_amount)} ${service.currency}`
                              : "Tarif sur devis"}
                          </span>
                          <Link
                            to={`/services/${service.slug}`}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700"
                          >
                            Détails <Icon name="chevron" size={16} />
                          </Link>
                        </div>
                      </Card>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
