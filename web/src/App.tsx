import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { DashboardLayout, PublicLayout, type NavItem } from "./components/layout";
import { LoadingBlock } from "./components/ui";
import { homePath, useSession } from "./lib/session";

import HomePage from "./pages/public/Home";
import ServicesPage from "./pages/public/Services";
import ServiceDetailPage from "./pages/public/ServiceDetail";
import RequestPage from "./pages/public/RequestPage";
import LoginPage from "./pages/public/Login";
import RegisterPage from "./pages/public/Register";
import ForgotPasswordPage from "./pages/public/ForgotPassword";
import ResetPasswordPage from "./pages/public/ResetPassword";
import VerifyEmailPage from "./pages/public/VerifyEmail";
import { ContactPage, NotFoundPage, PrivacyPage, TermsPage } from "./pages/public/Legal";

import ClientDashboard from "./pages/client/Dashboard";
import {
  ClientBeneficiariesPage,
  ClientBookingsPage,
  ClientInvoicesPage,
  ClientProfilePage,
} from "./pages/client/Bookings";
import { ClientRequestsPage } from "./pages/client/Requests";
import { ClientHistoryPage } from "./pages/client/History";

import { WorkerDashboardPage, WorkerMissionsPage } from "./pages/worker/Dashboard";
import { WorkerInterventionsPage } from "./pages/worker/Work";
import { WorkerProfilePage } from "./pages/worker/Profile";

import { AdminDashboardPage } from "./pages/admin/Dashboard";
import { AdminBookingsPage, AdminRequestsPage } from "./pages/admin/Operations";
import { AdminAgenciesPage, AdminClientsPage, AdminUsersPage, AdminWorkersPage } from "./pages/admin/People";
import { AdminCatalogPage, AdminFinancePage, AdminSettingsPage } from "./pages/admin/Catalog";
import { AdminAuditPage, AdminComplaintsPage, AdminIncidentsPage } from "./pages/admin/Quality";
import { AdminEmailsPage } from "./pages/admin/Emails";

const CLIENT_NAV: NavItem[] = [
  { to: "/espace", label: "Accueil", icon: "home", end: true },
  { to: "/espace/demandes", label: "Demandes", icon: "clipboard" },
  { to: "/espace/reservations", label: "Prestations", icon: "calendar" },
  { to: "/espace/factures", label: "Factures", icon: "wallet" },
  { to: "/espace/historique", label: "Historique", icon: "clock" },
  { to: "/espace/proches", label: "Mes proches", icon: "users" },
  { to: "/espace/profil", label: "Profil", icon: "settings" },
];

const WORKER_NAV: NavItem[] = [
  { to: "/intervenant", label: "Accueil", icon: "home", end: true },
  { to: "/intervenant/missions", label: "Missions", icon: "clipboard" },
  { to: "/intervenant/interventions", label: "Interventions", icon: "calendar" },
  { to: "/intervenant/profil", label: "Profil", icon: "settings" },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "Tableau de bord", icon: "home", end: true },
  { to: "/admin/demandes", label: "Demandes", icon: "clipboard" },
  { to: "/admin/reservations", label: "Réservations", icon: "calendar" },
  { to: "/admin/clients", label: "Clients", icon: "users" },
  { to: "/admin/intervenants", label: "Intervenants", icon: "shield" },
  { to: "/admin/agences", label: "Agences", icon: "pin" },
  { to: "/admin/catalogue", label: "Catalogue", icon: "services" },
  { to: "/admin/finance", label: "Finance", icon: "wallet" },
  { to: "/admin/incidents", label: "Incidents", icon: "alert" },
  { to: "/admin/reclamations", label: "Réclamations", icon: "heart" },
  { to: "/admin/utilisateurs", label: "Utilisateurs", icon: "settings" },
  { to: "/admin/journal", label: "Journal d'audit", icon: "document" },
  { to: "/admin/emails", label: "E-mails", icon: "mail" },
  { to: "/admin/parametres", label: "Paramètres", icon: "sparkle" },
];

function RequireAuth({ roles, children }: { roles: string[]; children: ReactNode }) {
  const { status, me } = useSession();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16">
        <LoadingBlock label="Vérification de la session…" />
      </div>
    );
  }
  if (status !== "authenticated" || !me) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to={`/connexion?next=${encodeURIComponent(target)}`} replace />;
  }
  if (!roles.includes(me.user.role_code)) {
    return <Navigate to={homePath(me)} replace />;
  }
  return <>{children}</>;
}

function ClientSpace({ title, children }: { title: string; children: ReactNode }) {
  return (
    <RequireAuth roles={["client"]}>
      <DashboardLayout nav={CLIENT_NAV} title={title}>
        {children}
      </DashboardLayout>
    </RequireAuth>
  );
}

function WorkerSpace({ title, children }: { title: string; children: ReactNode }) {
  return (
    <RequireAuth roles={["employee", "independent"]}>
      <DashboardLayout nav={WORKER_NAV} title={title}>
        {children}
      </DashboardLayout>
    </RequireAuth>
  );
}

function AdminSpace({ title, children }: { title: string; children: ReactNode }) {
  return (
    <RequireAuth roles={["super_admin", "direction", "admin", "agency_manager"]}>
      <DashboardLayout nav={ADMIN_NAV} title={title}>
        {children}
      </DashboardLayout>
    </RequireAuth>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicLayout>
            <HomePage />
          </PublicLayout>
        }
      />
      <Route
        path="/services"
        element={
          <PublicLayout>
            <ServicesPage />
          </PublicLayout>
        }
      />
      <Route path="/catalogue" element={<Navigate to="/services" replace />} />
      <Route
        path="/services/:slug"
        element={
          <PublicLayout>
            <ServiceDetailPage />
          </PublicLayout>
        }
      />
      <Route
        path="/demande"
        element={
          <RequireAuth roles={["client"]}>
            <PublicLayout>
              <RequestPage />
            </PublicLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/contact"
        element={
          <PublicLayout>
            <ContactPage />
          </PublicLayout>
        }
      />
      <Route
        path="/connexion"
        element={
          <PublicLayout>
            <LoginPage />
          </PublicLayout>
        }
      />
      <Route
        path="/inscription"
        element={
          <PublicLayout>
            <RegisterPage />
          </PublicLayout>
        }
      />
      <Route
        path="/mot-de-passe-oublie"
        element={
          <PublicLayout>
            <ForgotPasswordPage />
          </PublicLayout>
        }
      />
      <Route
        path="/reinitialiser-mot-de-passe"
        element={
          <PublicLayout>
            <ResetPasswordPage />
          </PublicLayout>
        }
      />
      <Route
        path="/verifier-email"
        element={
          <PublicLayout>
            <VerifyEmailPage />
          </PublicLayout>
        }
      />
      <Route
        path="/confidentialite"
        element={
          <PublicLayout>
            <PrivacyPage />
          </PublicLayout>
        }
      />
      <Route
        path="/conditions"
        element={
          <PublicLayout>
            <TermsPage />
          </PublicLayout>
        }
      />

      <Route path="/espace" element={<ClientSpace title="Tableau de bord"><ClientDashboard /></ClientSpace>} />
      <Route path="/espace/demandes" element={<ClientSpace title="Mes demandes"><ClientRequestsPage /></ClientSpace>} />
      <Route
        path="/espace/reservations"
        element={
          <ClientSpace title="Mes prestations">
            <ClientBookingsPage />
          </ClientSpace>
        }
      />
      <Route
        path="/espace/historique"
        element={
          <ClientSpace title="Mon historique">
            <ClientHistoryPage />
          </ClientSpace>
        }
      />
      <Route path="/espace/proches" element={<ClientSpace title="Mes proches"><ClientBeneficiariesPage /></ClientSpace>} />
      <Route path="/espace/factures" element={<ClientSpace title="Mes factures"><ClientInvoicesPage /></ClientSpace>} />
      <Route path="/espace/profil" element={<ClientSpace title="Mon profil"><ClientProfilePage /></ClientSpace>} />

      <Route
        path="/intervenant"
        element={
          <WorkerSpace title="Tableau de bord intervenant">
            <WorkerDashboardPage />
          </WorkerSpace>
        }
      />
      <Route
        path="/intervenant/missions"
        element={
          <WorkerSpace title="Mes missions">
            <WorkerMissionsPage />
          </WorkerSpace>
        }
      />
      <Route
        path="/intervenant/interventions"
        element={
          <WorkerSpace title="Mes interventions">
            <WorkerInterventionsPage />
          </WorkerSpace>
        }
      />
      <Route
        path="/intervenant/profil"
        element={
          <WorkerSpace title="Mon profil">
            <WorkerProfilePage />
          </WorkerSpace>
        }
      />

      <Route path="/admin" element={<AdminSpace title="Tableau de bord"><AdminDashboardPage /></AdminSpace>} />
      <Route path="/admin/demandes" element={<AdminSpace title="Demandes"><AdminRequestsPage /></AdminSpace>} />
      <Route
        path="/admin/reservations"
        element={
          <AdminSpace title="Réservations">
            <AdminBookingsPage />
          </AdminSpace>
        }
      />
      <Route path="/admin/clients" element={<AdminSpace title="Clients"><AdminClientsPage /></AdminSpace>} />
      <Route
        path="/admin/intervenants"
        element={
          <AdminSpace title="Intervenants">
            <AdminWorkersPage />
          </AdminSpace>
        }
      />
      <Route path="/admin/agences" element={<AdminSpace title="Agences"><AdminAgenciesPage /></AdminSpace>} />
      <Route path="/admin/catalogue" element={<AdminSpace title="Catalogue"><AdminCatalogPage /></AdminSpace>} />
      <Route path="/admin/finance" element={<AdminSpace title="Finance"><AdminFinancePage /></AdminSpace>} />
      <Route path="/admin/incidents" element={<AdminSpace title="Incidents"><AdminIncidentsPage /></AdminSpace>} />
      <Route
        path="/admin/reclamations"
        element={
          <AdminSpace title="Réclamations">
            <AdminComplaintsPage />
          </AdminSpace>
        }
      />
      <Route path="/admin/utilisateurs" element={<AdminSpace title="Utilisateurs"><AdminUsersPage /></AdminSpace>} />
      <Route path="/admin/journal" element={<AdminSpace title="Journal d'audit"><AdminAuditPage /></AdminSpace>} />
      <Route path="/admin/emails" element={<AdminSpace title="E-mails transactionnels"><AdminEmailsPage /></AdminSpace>} />
      <Route path="/admin/parametres" element={<AdminSpace title="Paramètres"><AdminSettingsPage /></AdminSpace>} />

      <Route
        path="*"
        element={
          <PublicLayout>
            <NotFoundPage />
          </PublicLayout>
        }
      />
    </Routes>
  );
}
