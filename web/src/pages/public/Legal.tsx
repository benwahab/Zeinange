import { Link } from "react-router-dom";
import { Alert, Card } from "../../components/ui";
import { useApi } from "../../lib/useApi";
import type { PublicConfig } from "../../lib/types";

export function PrivacyPage() {
  const config = useApi<PublicConfig>("/public/config");
  const version = config.data?.legal.privacy_policy_version;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold sm:text-3xl">Politique de confidentialité</h1>
      <p className="mt-2 text-sm text-ink-500">
        Version en vigueur : {version || "document en cours de validation"}
      </p>

      <Alert tone="warning" title="Document en cours de finalisation">
        Cette politique décrit les traitements réellement mis en œuvre par la plateforme. Les mentions légales
        (raison sociale, immatriculation, coordonnées officielles) seront publiées dès validation par ZEINANGE.
      </Alert>

      <div className="mt-6 space-y-4">
        <Card>
          <h2 className="text-lg font-semibold">Données collectées</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-700">
            <li>Identité et coordonnées du client (nom, téléphone, e-mail, localité).</li>
            <li>Informations sur le bénéficiaire : nom, lien avec le client, besoins d'accompagnement.</li>
            <li>Informations de santé strictement nécessaires, lorsque vous les transmettez volontairement.</li>
            <li>Adresse du domicile et consignes d'accès, nécessaires à la réalisation de la prestation.</li>
            <li>Historique des demandes, devis, réservations, interventions et factures.</li>
          </ul>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Finalités et base du traitement</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            Les données servent à instruire votre demande, organiser les prestations, assurer le suivi des
            intervenants, établir la facturation et respecter nos obligations. Le traitement repose sur votre
            consentement explicite, communiqué au moment de la demande, et sur l'exécution de la prestation.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Confidentialité et accès</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            L'accès est limité selon le rôle : un intervenant ne voit que les missions qui lui sont affectées, un
            responsable d'agence uniquement son périmètre. Les informations de santé et les adresses sont
            réservées aux personnes habilitées. Chaque action sensible est journalisée.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Conservation et sécurité</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            Les données sont conservées pendant la durée de la relation contractuelle et les délais légaux
            applicables. Les documents sont stockés dans un espace privé, non accessible publiquement, et les
            échanges sont chiffrés en transit.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Vos droits</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            Vous pouvez demander l'accès, la rectification ou la suppression de vos données, ainsi que la
            limitation de leur traitement. Les modalités de contact seront précisées dès publication des mentions
            légales.
          </p>
        </Card>
      </div>

      <p className="mt-8 text-sm text-ink-500">
        Voir aussi les <Link to="/conditions" className="font-semibold text-teal-700">conditions d'utilisation</Link>.
      </p>
    </div>
  );
}

export function TermsPage() {
  const config = useApi<PublicConfig>("/public/config");
  const version = config.data?.legal.terms_version;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold sm:text-3xl">Conditions d'utilisation</h1>
      <p className="mt-2 text-sm text-ink-500">
        Version en vigueur : {version || "document en cours de validation"}
      </p>

      <Alert tone="warning" title="Document en cours de finalisation">
        Ces conditions décrivent le fonctionnement de la plateforme. Les conditions contractuelles définitives et
        les mentions légales seront publiées après validation.
      </Alert>

      <div className="mt-6 space-y-4">
        <Card>
          <h2 className="text-lg font-semibold">Objet du service</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            ZEINANGE met en relation des clients et des intervenants pour des prestations d'accompagnement et
            d'aide à domicile non médicales. Les actes médicaux ou paramédicaux ne font pas partie des prestations.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Demandes, devis et réservations</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            Une demande en ligne ne constitue pas une réservation confirmée. La prestation devient effective après
            validation du devis et confirmation de la planification par ZEINANGE. Les tarifs sont établis sur
            devis, en fonction des besoins évalués.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Comptes et sécurité</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            Vous êtes responsable de la confidentialité de vos identifiants. Les comptes intervenants et
            administratifs sont créés par ZEINANGE ; un mot de passe temporaire doit être changé à la première
            connexion. Toute utilisation non autorisée doit être signalée.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Annulation et incidents</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            Les demandes d'annulation, les remplacements et les incidents sont traités par ZEINANGE. Les conditions
            financières d'annulation seront précisées dans le devis et les conditions contractuelles.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Service de sécurité à domicile</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            Ce service est soumis à la vérification des autorisations et obligations réglementaires applicables au
            Niger. Il reste indisponible à la commande tant que cette vérification n'est pas finalisée.
          </p>
        </Card>
      </div>

      <p className="mt-8 text-sm text-ink-500">
        Voir aussi la{" "}
        <Link to="/confidentialite" className="font-semibold text-teal-700">
          politique de confidentialité
        </Link>
        .
      </p>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-20 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-teal-700">Erreur 404</p>
      <h1 className="mt-3 text-3xl font-bold">Page introuvable</h1>
      <p className="mt-3 text-sm text-ink-600">
        La page demandée n'existe pas ou a été déplacée.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-full bg-teal-700 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-800"
      >
        Revenir à l'accueil
      </Link>
    </div>
  );
}

export function ContactPage() {
  const config = useApi<PublicConfig>("/public/config");
  const phone = config.data?.support.phone ?? null;
  const email = config.data?.support.email ?? null;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold sm:text-3xl">Nous contacter</h1>
      <p className="mt-2 text-sm text-ink-600">
        ZEINANGE accompagne les familles à Zinder au lancement, puis progressivement dans les autres régions du
        Niger. Pour toute question sur une prestation, une demande en cours ou une facture, contactez-nous.
      </p>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold">Coordonnées</h2>
        {phone || email ? (
          <ul className="mt-3 space-y-2 text-sm text-ink-700">
            {phone ? (
              <li>
                Téléphone :{" "}
                <a className="font-semibold text-teal-700" href={`tel:${phone}`}>
                  {phone}
                </a>
              </li>
            ) : null}
            {email ? (
              <li>
                E-mail :{" "}
                <a className="font-semibold text-teal-700" href={`mailto:${email}`}>
                  {email}
                </a>
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-600">
            Les coordonnées officielles seront publiées dès validation par ZEINANGE. En attendant, vous pouvez
            créer votre compte et envoyer une demande : un conseiller vous contactera à réception.
          </p>
        )}
      </Card>

      <Card className="mt-4">
        <h2 className="text-lg font-semibold">Une demande à formuler ?</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">
          Les demandes de prestation passent par votre espace client : elles y sont enregistrées, suivies et
          documentées. Créez votre compte pour commencer.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/inscription"
            className="rounded-full bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Créer mon compte
          </Link>
          <Link
            to="/services"
            className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-teal-800 ring-1 ring-teal-700/20 hover:bg-aqua-50"
          >
            Voir les services
          </Link>
        </div>
      </Card>
    </div>
  );
}
