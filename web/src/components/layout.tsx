import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Icon, Logo } from "./icons";
import { Button } from "./ui";

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
}

// ------------------------------------------------------------------ espace public

const PUBLIC_LINKS = [
  { to: "/", label: "Accueil" },
  { to: "/services", label: "Nos services" },
  { to: "/demande", label: "Demander" },
  { to: "/contact", label: "Contact" },
];

export function PublicLayout({ children }: { children: ReactNode }) {
  const { status, me } = useSession();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const spaceLink =
    me?.user.role_code === "client"
      ? "/espace"
      : me?.user.role_code === "employee" || me?.user.role_code === "independent"
        ? "/intervenant"
        : "/admin";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-white/60 bg-white/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link
            to="/"
            aria-label="ZEINANGE, accueil"
            className="inline-block transition-transform duration-300 hover:scale-[1.02]"
          >
            <Logo />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Navigation principale">
            {PUBLIC_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                className={({ isActive }) =>
                  [
                    "relative px-4 py-2 text-sm font-medium transition-colors duration-300",
                    "after:absolute after:inset-x-4 after:bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-teal-600 after:transition-transform after:duration-300",
                    "hover:text-teal-800 hover:after:scale-x-100 focus-visible:after:scale-x-100",
                    isActive ? "text-teal-900 after:scale-x-100" : "text-ink-700 after:scale-x-0",
                  ].join(" ")
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            {status === "authenticated" ? (
              <Button variant="secondary" size="sm" onClick={() => navigate(spaceLink)}>
                Mon espace
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => navigate("/connexion")}>
                  Se connecter
                </Button>
                <Button
                  size="sm"
                  className="hover:-translate-y-0.5 hover:shadow-[0_14px_26px_-14px_rgba(13,148,136,1)] motion-reduce:hover:translate-y-0"
                  onClick={() => navigate("/inscription")}
                >
                  Créer un compte
                </Button>
              </>
            )}
          </div>

          <button
            type="button"
            className="rounded-full p-2 text-ink-700 md:hidden"
            aria-expanded={open}
            aria-controls="public-menu"
            aria-label="Ouvrir le menu"
            onClick={() => setOpen((value) => !value)}
          >
            <Icon name={open ? "close" : "menu"} size={24} />
          </button>
        </div>

        {open ? (
          <div id="public-menu" className="border-t border-white/60 bg-white px-4 pb-4 md:hidden">
            <nav className="flex flex-col gap-1 py-2" aria-label="Navigation mobile">
              {PUBLIC_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === "/"}
                  className="rounded-2xl px-4 py-3 text-sm font-medium text-ink-800 transition duration-300 hover:translate-x-1 hover:bg-aqua-50 hover:text-teal-800 motion-reduce:hover:translate-x-0"
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <div className="flex flex-col gap-2">
              {status === "authenticated" ? (
                <Button onClick={() => navigate(spaceLink)}>Mon espace</Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => navigate("/connexion")}>
                    Se connecter
                  </Button>
                  <Button onClick={() => navigate("/inscription")}>Créer un compte</Button>
                </>
              )}
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-16 border-t border-white/60 bg-white/70">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Logo />
            <p className="mt-3 text-sm leading-relaxed text-ink-500">
              Services d'accompagnement et de prestations à domicile au Niger.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-800">Prestations</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-500">
              <li>
                <Link to="/#services" className="link-underline hover:text-teal-700">
                  Nos prestations
                </Link>
              </li>
              <li>
                <Link to="/services" className="link-underline hover:text-teal-700">
                  Catalogue des services
                </Link>
              </li>
              <li>
                <Link to="/demande" className="link-underline hover:text-teal-700">
                  Demander une prestation
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-800">Votre compte</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-500">
              <li>
                <Link to="/connexion" className="link-underline hover:text-teal-700">
                  Se connecter
                </Link>
              </li>
              <li>
                <Link to="/inscription" className="link-underline hover:text-teal-700">
                  Créer un compte client
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-800">Informations</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-500">
              <li>
                <Link to="/confidentialite" className="link-underline hover:text-teal-700">
                  Confidentialité
                </Link>
              </li>
              <li>
                <Link to="/conditions" className="link-underline hover:text-teal-700">
                  Conditions d'utilisation
                </Link>
              </li>
              <li>
                <Link to="/contact" className="link-underline hover:text-teal-700">
                  Contact
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-ink-900/5 px-4 py-4 text-center text-xs text-ink-500">
          © {new Date().getFullYear()} ZEINANGE. Les mentions légales et informations d'immatriculation seront
          publiées dès validation.
        </div>
      </footer>
    </div>
  );
}

// ------------------------------------------------------------------ espace connecté

export function DashboardLayout({
  nav,
  title,
  children,
}: {
  nav: NavItem[];
  title: string;
  children: ReactNode;
}) {
  const { me, logout } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await api.get<{ unread: number }>("/notifications/unread-count");
        if (!cancelled) setUnread(response.unread);
      } catch {
        /* silencieux : la pastille n'est pas critique */
      }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [location.pathname]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const bottomNav = nav.slice(0, 4);

  return (
    <div className="min-h-dvh bg-aqua-50/60">
      <div className="mx-auto flex w-full max-w-7xl">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-white/60 bg-white/70 px-4 py-5 lg:flex">
          <Link to="/" aria-label="ZEINANGE, accueil">
            <Logo />
          </Link>

          <nav className="mt-8 flex-1 space-y-1" aria-label="Navigation de l'espace">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-teal-600 text-white shadow-[0_10px_25px_-16px_rgba(13,148,136,0.9)]"
                      : "text-ink-700 hover:bg-aqua-50"
                  }`
                }
              >
                <Icon name={item.icon} size={18} />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="rounded-2xl bg-aqua-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">{me?.user.role_name}</p>
            <p className="mt-1 truncate text-sm font-medium text-ink-900">{me?.user.full_name}</p>
            {me?.agency ? <p className="truncate text-xs text-ink-500">{me.agency.name}</p> : null}
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-ink-700 hover:text-rose-600"
            >
              <Icon name="logout" size={14} /> Se déconnecter
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1 pb-24 lg:pb-0">
          <header className="sticky top-0 z-30 border-b border-white/60 bg-aqua-50/80 px-4 py-3 backdrop-blur lg:px-8">
            <div className="flex items-center justify-between gap-3">
              <div className="lg:hidden">
                <Logo />
              </div>
              <h2 className="hidden text-lg font-bold text-ink-900 lg:block">{title}</h2>
              <div className="flex items-center gap-2">
                <Link
                  to={`${nav[0]?.to ?? "/"}#notifications`}
                  className="relative rounded-full bg-white p-2.5 text-ink-700 shadow-sm"
                  aria-label={`Notifications${unread > 0 ? ` (${unread} non lues)` : ""}`}
                >
                  <Icon name="bell" size={18} />
                  {unread > 0 ? (
                    <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </Link>
                <button
                  type="button"
                  onClick={() => setMenuOpen((value) => !value)}
                  className="rounded-full bg-white px-3 py-2 text-sm font-semibold text-ink-800 shadow-sm lg:hidden"
                  aria-expanded={menuOpen}
                  aria-label="Menu du compte"
                >
                  {me?.user.full_name.split(" ")[0] ?? "Compte"}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="hidden items-center gap-2 rounded-full bg-white px-3 py-2 text-sm font-medium text-ink-700 shadow-sm hover:text-rose-600 lg:inline-flex"
                >
                  <Icon name="logout" size={16} /> Quitter
                </button>
              </div>
            </div>
            {menuOpen ? (
              <div className="mt-3 rounded-2xl bg-white p-3 shadow-card lg:hidden">
                <p className="text-sm font-semibold text-ink-900">{me?.user.full_name}</p>
                <p className="text-xs text-ink-500">{me?.user.role_name}</p>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-rose-600"
                >
                  <Icon name="logout" size={16} /> Se déconnecter
                </button>
              </div>
            ) : null}
          </header>

          <div className="px-4 py-6 lg:px-8">{children}</div>
        </div>
      </div>

      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/60 bg-white/95 backdrop-blur lg:hidden"
        aria-label="Navigation mobile"
      >
        <div className="mx-auto flex max-w-md items-stretch justify-between px-2 pt-2">
          {bottomNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[11px] font-medium ${
                  isActive ? "text-teal-700" : "text-ink-500"
                }`
              }
            >
              <Icon name={item.icon} size={20} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
