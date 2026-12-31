"use client";

import {
  AlertCircle,
  AlertTriangle,
  BadgePercent,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Boxes,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns3,
  HelpCircle,
  History,
  Info,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  Table2,
  Tags,
  Target,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { CommandPaletteModal } from "@/components/layout/CommandPaletteModal";
import {
  WhatsNewModal,
  useWhatsNewUnread,
} from "@/components/layout/WhatsNewModal";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { ToastProvider } from "@/components/ui/ToastProvider";
import type { AuthUser } from "@/lib/auth";
import type { BrandingSettingsDTO } from "@/lib/branding";
import {
  MANUAL_SECTIONS,
  resolveManualSectionForPath,
} from "@/lib/manual-content";
import {
  resolveBreadcrumbsForPath,
  type CommandPaletteEntry,
} from "@/lib/navigation-helpers";
import type { HeaderNotificationItem } from "@/lib/notifications";
import {
  hasAnyPermission,
  hasPermission,
  type PermissionCode,
} from "@/lib/permissions";
import { LATEST_RELEASE_DATE_LABEL } from "@/lib/whats-new";

interface NavItem {
  href: string;
  label: string;
  badge?: string;
  permissions: PermissionCode[];
  anyPermissions?: PermissionCode[];
  requiresInventoryEnabled?: boolean;
  requiresAiEnabled?: boolean;
  requiresIntegrationsEnabled?: boolean;
  icon:
    | "dashboard"
    | "reports"
    | "finance"
    | "ai"
    | "calculator"
    | "comparison-matrix"
    | "pricing-tables"
    | "pricing-options"
    | "history"
    | "products"
    | "inventory"
    | "negotiations"
    | "platforms"
    | "ml-integration"
    | "users"
    | "roles"
    | "parameters"
    | "settings"
    | "audit"
    | "manual";
}

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "visao-geral",
    label: "Visão Geral",
    items: [
      {
        href: "/",
        label: "Dashboard",
        permissions: ["dashboard:view"],
        icon: "dashboard",
      },
      {
        href: "/relatorios",
        label: "Relatórios do Gestor",
        permissions: ["reports:view"],
        icon: "reports",
      },
      {
        href: "/financeiro/ponto-equilibrio",
        label: "Equilíbrio & Curva ABC",
        permissions: ["finance:view"],
        icon: "finance",
      },
      {
        href: "/ia",
        label: "Copiloto IA",
        permissions: [],
        anyPermissions: ["ai:use", "ai:optimizer"],
        requiresAiEnabled: true,
        icon: "ai",
      },
    ],
  },
  {
    id: "precificacao",
    label: "Precificação",
    items: [
      {
        href: "/calculadora",
        label: "Calculadora",
        permissions: ["calculator:view"],
        icon: "calculator",
      },
      {
        href: "/precificacao/matriz",
        label: "Matriz Comparativa",
        permissions: ["calculator:view", "products:view", "platforms:view"],
        icon: "comparison-matrix",
      },
      {
        href: "/precificacao/tabelas",
        label: "Tabelas Criadas",
        permissions: ["pricing_tables:view"],
        icon: "pricing-tables",
      },
      {
        href: "/precificacao/tipos",
        label: "Tipos de Precificação",
        permissions: ["pricing_options:view"],
        icon: "pricing-options",
      },
      {
        href: "/precificacao/historico",
        label: "Histórico de Preços",
        permissions: ["history:view"],
        icon: "history",
      },
      {
        href: "/plataformas",
        label: "Plataformas",
        permissions: ["platforms:view"],
        icon: "platforms",
      },
    ],
  },
  {
    id: "catalogo",
    label: "Catálogo",
    items: [
      {
        href: "/produtos",
        label: "Produtos",
        permissions: ["products:view"],
        icon: "products",
      },
      {
        href: "/estoque",
        label: "Estoque",
        badge: "BETA",
        permissions: ["inventory:view"],
        requiresInventoryEnabled: true,
        icon: "inventory",
      },
      {
        href: "/produtos/negociacoes",
        label: "Condições Comerciais",
        permissions: ["negotiations:view"],
        icon: "negotiations",
      },
    ],
  },
  {
    id: "integracoes",
    label: "Integrações",
    items: [
      {
        href: "/integracoes/mercadolivre",
        label: "Mercado Livre",
        badge: "BETA",
        permissions: ["integrations:view"],
        requiresIntegrationsEnabled: true,
        icon: "ml-integration",
      },
    ],
  },
  {
    id: "administracao",
    label: "Administração",
    items: [
      {
        href: "/usuarios",
        label: "Usuários",
        permissions: ["users:view"],
        icon: "users",
      },
      {
        href: "/perfis",
        label: "Perfis e Permissões",
        permissions: ["roles:view"],
        icon: "roles",
      },
      {
        href: "/parametros",
        label: "Parâmetros",
        permissions: ["parameters:view"],
        icon: "parameters",
      },
      {
        href: "/configuracoes",
        label: "Personalização",
        permissions: ["settings:view"],
        icon: "settings",
      },
      {
        href: "/auditoria",
        label: "Auditoria",
        permissions: ["audit:view"],
        icon: "audit",
      },
    ],
  },
  {
    id: "ajuda",
    label: "Ajuda",
    items: [
      {
        href: "/manual",
        label: "Manual de Uso",
        permissions: ["manual:view"],
        icon: "manual",
      },
    ],
  },
];

function NavIcon({ name }: { name: NavItem["icon"] }) {
  switch (name) {
    case "dashboard":
      return <LayoutDashboard className="h-4 w-4" aria-hidden="true" />;
    case "reports":
      return <BarChart3 className="h-4 w-4" aria-hidden="true" />;
    case "finance":
      return <Target className="h-4 w-4" aria-hidden="true" />;
    case "ai":
      return <Bot className="h-4 w-4" aria-hidden="true" />;
    case "calculator":
      return <Calculator className="h-4 w-4" aria-hidden="true" />;
    case "comparison-matrix":
      return <Columns3 className="h-4 w-4" aria-hidden="true" />;
    case "pricing-tables":
      return <Table2 className="h-4 w-4" aria-hidden="true" />;
    case "pricing-options":
      return <Tags className="h-4 w-4" aria-hidden="true" />;
    case "history":
      return <History className="h-4 w-4" aria-hidden="true" />;
    case "products":
      return <Package className="h-4 w-4" aria-hidden="true" />;
    case "inventory":
      return <Boxes className="h-4 w-4" aria-hidden="true" />;
    case "negotiations":
      return <BadgePercent className="h-4 w-4" aria-hidden="true" />;
    case "platforms":
      return <Store className="h-4 w-4" aria-hidden="true" />;
    case "ml-integration":
      return <Link2 className="h-4 w-4" aria-hidden="true" />;
    case "users":
      return <Users className="h-4 w-4" aria-hidden="true" />;
    case "roles":
      return <ShieldCheck className="h-4 w-4" aria-hidden="true" />;
    case "parameters":
      return <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />;
    case "settings":
      return <Palette className="h-4 w-4" aria-hidden="true" />;
    case "audit":
      return <ScrollText className="h-4 w-4" aria-hidden="true" />;
    case "manual":
      return <BookOpen className="h-4 w-4" aria-hidden="true" />;
  }
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = "precificahub:ui:sidebar-collapsed:v1";
const COLLAPSED_GROUPS_STORAGE_KEY = "precificahub:ui:collapsed-groups:v1";
const UI_PREFS_EVENT = "precificahub:ui-prefs-change";

function subscribeUiPrefs(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => callback();
  window.addEventListener("storage", onChange);
  window.addEventListener(UI_PREFS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(UI_PREFS_EVENT, onChange);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getCollapsedGroupsSnapshot(): string {
  if (typeof window === "undefined") return "{}";
  try {
    return window.localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

export function AppShell({
  user,
  branding,
  enableInventoryManagement = true,
  enableAiCopilot = true,
  enableMarketplaceIntegrations = true,
  forceDefaultPasswordChange = false,
  initialNotifications = [],
  children,
}: {
  user: AuthUser;
  branding: BrandingSettingsDTO;
  enableInventoryManagement?: boolean;
  enableAiCopilot?: boolean;
  enableMarketplaceIntegrations?: boolean;
  forceDefaultPasswordChange?: boolean;
  initialNotifications?: HeaderNotificationItem[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const mustChangeDefaultPassword =
    forceDefaultPasswordChange && user.usesDefaultPassword;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const sidebarCollapsed = useSyncExternalStore(
    subscribeUiPrefs,
    getSidebarCollapsedSnapshot,
    () => false
  );
  const collapsedGroupsRaw = useSyncExternalStore(
    subscribeUiPrefs,
    getCollapsedGroupsSnapshot,
    () => "{}"
  );
  const collapsedGroups = useMemo<Record<string, boolean>>(() => {
    try {
      const parsed = JSON.parse(collapsedGroupsRaw);
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, boolean>)
        : {};
    } catch {
      return {};
    }
  }, [collapsedGroupsRaw]);
  const [notificationOverride, setNotificationOverride] = useState<{
    base: HeaderNotificationItem[];
    items: HeaderNotificationItem[];
  } | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [refreshingNotifications, setRefreshingNotifications] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const hasUnreadWhatsNew = useWhatsNewUnread(user.id);

  const notifications =
    notificationOverride && notificationOverride.base === initialNotifications
      ? notificationOverride.items
      : initialNotifications;

  useEffect(() => {
    if (mustChangeDefaultPassword && pathname !== "/perfil") {
      router.replace("/perfil");
    }
  }, [mustChangeDefaultPassword, pathname, router]);

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (!notificationsOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [notificationsOpen]);

  async function refreshNotifications() {
    setRefreshingNotifications(true);
    try {
      const response = await fetch("/api/notifications");
      if (response.ok) {
        const payload = await response.json();
        setNotificationOverride({
          base: initialNotifications,
          items: payload.notifications ?? [],
        });
      }
    } finally {
      setRefreshingNotifications(false);
    }
  }

  function toggleSidebarCollapsed() {
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        sidebarCollapsed ? "0" : "1"
      );
      window.dispatchEvent(new Event(UI_PREFS_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  function toggleGroup(groupId: string) {
    const next = {
      ...collapsedGroups,
      [groupId]: !collapsedGroups[groupId],
    };
    try {
      window.localStorage.setItem(
        COLLAPSED_GROUPS_STORAGE_KEY,
        JSON.stringify(next)
      );
      window.dispatchEvent(new Event(UI_PREFS_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        (!item.requiresInventoryEnabled || enableInventoryManagement) &&
        (!item.requiresAiEnabled || enableAiCopilot) &&
        (!item.requiresIntegrationsEnabled || enableMarketplaceIntegrations) &&
        item.permissions.every((perm) => hasPermission(user.permissions, perm)) &&
        (!item.anyPermissions ||
          hasAnyPermission(user.permissions, item.anyPermissions))
    ),
  })).filter((group) => group.items.length > 0);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const canViewManual = hasPermission(user.permissions, "manual:view");

  const commandPaletteItems = useMemo<CommandPaletteEntry[]>(() => {
    const items: CommandPaletteEntry[] = [];
    for (const group of visibleNavGroups) {
      for (const navItem of group.items) {
        items.push({
          id: `nav-${navItem.href}`,
          title: navItem.label,
          subtitle: `${group.label} • ${navItem.href}`,
          group: "Telas",
          href: navItem.href,
          keywords: [group.label, navItem.badge ?? ""],
        });
      }
    }
    if (canViewManual) {
      for (const section of MANUAL_SECTIONS) {
        items.push({
          id: `manual-${section.id}`,
          title: section.title,
          subtitle: `Guia do Manual • ${section.route}`,
          group: "Manual",
          href: `/manual#secao-${section.id}`,
          keywords: section.keywords,
        });
      }
    }
    return items;
  }, [visibleNavGroups, canViewManual]);

  const breadcrumbs = resolveBreadcrumbsForPath(pathname);

  function renderSidebar(compact: boolean) {
    return (
      <div
        className="flex h-full flex-col"
        style={{
          backgroundColor: branding.sidebarBgColor,
          color: branding.sidebarTextColor,
        }}
      >
        <div
          className={`flex items-center border-b border-white/10 py-4 ${
            compact ? "flex-col gap-2 px-2" : "justify-between px-4"
          }`}
        >
          <Link
            href="/"
            title={branding.companyName}
            className="flex min-w-0 items-center gap-3"
          >
            {branding.logoDataUrl ? (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/95 p-1 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={branding.logoDataUrl}
                  alt={`Logomarca ${branding.companyName}`}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: branding.primaryColor }}
              >
                <Calculator className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            {!compact ? (
              <div className="min-w-0">
                <span className="block truncate text-sm font-bold tracking-tight">
                  {branding.companyName}
                </span>
                <span className="block truncate text-[11px] opacity-70">
                  {branding.companySubtitle}
                </span>
              </div>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={compact ? "Expandir menu lateral" : "Recolher menu lateral"}
            aria-label={compact ? "Expandir menu lateral" : "Recolher menu lateral"}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg opacity-70 transition hover:bg-white/10 hover:opacity-100 lg:inline-flex"
          >
            {compact ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg opacity-75 hover:bg-white/10 hover:opacity-100 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Navegação principal"
          className={`flex-1 overflow-y-auto ${compact ? "space-y-2 p-2" : "space-y-4 p-3"}`}
        >
          {visibleNavGroups.map((group) => {
            const isCollapsed = !compact && Boolean(collapsedGroups[group.id]);

            return (
              <div key={group.id}>
                {!compact ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={!isCollapsed}
                    aria-controls={`nav-group-${group.id}`}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-65 transition hover:bg-white/10 hover:opacity-100"
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        isCollapsed ? "-rotate-90" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <div className="my-1 border-t border-white/10" />
                )}

                {!isCollapsed ? (
                  <div
                    id={compact ? undefined : `nav-group-${group.id}`}
                    className="mt-1 space-y-1"
                  >
                    {group.items.map((item) => {
                      const isActive =
                        item.href === "/" || item.href === "/produtos"
                          ? pathname === item.href
                          : pathname.startsWith(item.href);

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          title={compact ? item.label : undefined}
                          onClick={() => setMobileMenuOpen(false)}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex min-h-11 items-center rounded-xl text-sm font-medium transition ${
                            compact
                              ? "justify-center px-2 py-2.5"
                              : "gap-3 px-3.5 py-2.5"
                          } ${
                            isActive
                              ? "text-white shadow-sm"
                              : "opacity-80 hover:bg-white/10 hover:opacity-100"
                          }`}
                          style={
                            isActive
                              ? { backgroundColor: branding.primaryColor }
                              : undefined
                          }
                        >
                          <NavIcon name={item.icon} />
                          {!compact ? (
                            <>
                              <span className="truncate">{item.label}</span>
                              {item.badge ? (
                                <span
                                  className={`ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ring-1 ${
                                    isActive
                                      ? "bg-white/20 text-white ring-white/40"
                                      : "bg-amber-400/20 text-amber-200 ring-amber-300/40"
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              ) : null}
                            </>
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <Link
            href="/perfil"
            title={compact ? `${user.name} (${user.role.name})` : undefined}
            onClick={() => setMobileMenuOpen(false)}
            className={`block rounded-xl bg-white/10 transition hover:bg-white/15 ${
              compact ? "px-2 py-2.5 text-center" : "px-3.5 py-3"
            }`}
          >
            {compact ? (
              <KeyRound className="mx-auto h-4 w-4" aria-hidden="true" />
            ) : (
              <>
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs opacity-70">{user.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium text-white"
                    style={{ backgroundColor: branding.primaryColor }}
                  >
                    {user.role.name}
                  </span>
                  {user.usesDefaultPassword ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                      <KeyRound className="h-3 w-3" aria-hidden="true" />
                      Trocar senha
                    </span>
                  ) : null}
                </div>
              </>
            )}
          </Link>
        </div>
      </div>
    );
  }

  const hasCriticalNotification = notifications.some(
    (item) => item.severity === "critical"
  );
  const hasWarningNotification = notifications.some(
    (item) => item.severity === "warning"
  );
  const hasOpportunityNotification = notifications.some(
    (item) => item.severity === "opportunity"
  );
  const contextualHelp = resolveManualSectionForPath(pathname);

  return (
    <ToastProvider>
      <div className="flex min-h-screen bg-slate-50 print:bg-white">
        {/* Sidebar Desktop */}
        <aside
          className={`hidden shrink-0 transition-[width] duration-200 lg:block print:hidden ${
            sidebarCollapsed ? "w-[72px]" : "w-64"
          }`}
        >
          {renderSidebar(sidebarCollapsed)}
        </aside>

        {/* Drawer Mobile */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-40 flex lg:hidden print:hidden">
            <div
              className="fixed inset-0 bg-slate-900/60"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-50 w-72 max-w-[85vw] shrink-0">
              {renderSidebar(false)}
            </aside>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 sm:px-6 print:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menu de navegação"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <nav
                aria-label="Localização atual"
                className="flex min-w-0 items-center gap-1.5 text-sm"
              >
                {breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <Fragment key={`${crumb.label}-${idx}`}>
                      {idx > 0 ? (
                        <ChevronRight
                          className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:inline"
                          aria-hidden="true"
                        />
                      ) : null}
                      {crumb.href && !isLast ? (
                        <Link
                          href={crumb.href}
                          className="hidden truncate font-medium text-slate-500 transition hover:text-indigo-700 sm:inline"
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span
                          className={`truncate ${
                            isLast
                              ? "font-semibold text-slate-900"
                              : "hidden text-slate-500 sm:inline"
                          }`}
                        >
                          {crumb.label}
                        </span>
                      )}
                    </Fragment>
                  );
                })}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                title="Busca rápida (Ctrl+K)"
                aria-label="Abrir busca rápida"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 sm:px-3"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span className="hidden md:inline">Buscar...</span>
                <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 md:inline">
                  Ctrl+K
                </kbd>
              </button>

              {canViewManual && contextualHelp ? (
                <Link
                  href={`/manual#secao-${contextualHelp.id}`}
                  title={`Ajuda desta tela: ${contextualHelp.title}`}
                  aria-label={`Ajuda sobre ${contextualHelp.title}`}
                  className="hidden h-10 w-10 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50/70 text-indigo-700 transition hover:bg-indigo-100 sm:inline-flex"
                >
                  <HelpCircle className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : null}

              {canViewManual ? (
                <Link
                  href="/manual"
                  title="Manual de Uso"
                  aria-label="Abrir Manual de Uso"
                  className="hidden h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-indigo-700 sm:inline-flex"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : null}

            <IconHintButton
              onClick={() => setWhatsNewOpen(true)}
              hint={`Novidades da atualização (${LATEST_RELEASE_DATE_LABEL})`}
              icon={
                <Sparkles
                  className="h-4 w-4 text-indigo-600"
                  aria-hidden="true"
                />
              }
              badge={hasUnreadWhatsNew ? "!" : null}
              variant="secondary"
              hintPosition="bottom"
            />

            <div ref={notificationsRef} className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                aria-expanded={notificationsOpen}
                aria-label={
                  notifications.length > 0
                    ? `Notificações (${notifications.length} alerta(s))`
                    : "Notificações"
                }
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {notifications.length > 0 ? (
                  <span
                    className={`absolute -top-1 -right-1 inline-flex min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${
                      hasCriticalNotification
                        ? "bg-rose-600"
                        : hasWarningNotification
                          ? "bg-amber-500"
                          : hasOpportunityNotification
                            ? "bg-indigo-600"
                            : "bg-sky-600"
                    }`}
                  >
                    {notifications.length}
                  </span>
                ) : null}
              </button>

              {notificationsOpen ? (
                <div
                  role="dialog"
                  aria-label="Central de alertas"
                  className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Alertas do Sistema
                    </span>
                    <button
                      type="button"
                      onClick={refreshNotifications}
                      disabled={refreshingNotifications}
                      aria-label="Atualizar alertas"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          refreshingNotifications ? "animate-spin" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3 py-3 text-xs text-emerald-800">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>Tudo em ordem! Nenhum alerta pendente.</span>
                    </div>
                  ) : (
                    <ul className="max-h-80 space-y-1.5 overflow-y-auto">
                      {notifications.map((item) => (
                        <li key={item.id}>
                          <Link
                            href={item.href}
                            onClick={() => setNotificationsOpen(false)}
                            className={`flex items-start gap-2.5 rounded-xl border p-2.5 transition ${
                              item.severity === "opportunity"
                                ? "border-indigo-100 bg-indigo-50/40 hover:border-indigo-200 hover:bg-indigo-50/80"
                                : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {item.severity === "critical" ? (
                              <AlertTriangle
                                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                                aria-hidden="true"
                              />
                            ) : item.severity === "warning" ? (
                              <AlertCircle
                                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                                aria-hidden="true"
                              />
                            ) : item.severity === "opportunity" ? (
                              <Sparkles
                                className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                                aria-hidden="true"
                              />
                            ) : (
                              <Info
                                className="mt-0.5 h-4 w-4 shrink-0 text-sky-600"
                                aria-hidden="true"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-xs font-semibold text-slate-900">
                                  {item.title}
                                </p>
                                {item.severity === "opportunity" ? (
                                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-indigo-700">
                                    IA
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                                {item.description}
                              </p>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            <Link
              href="/perfil"
              title="Meu Perfil e Senha"
              className="hidden rounded-lg px-2 py-1 text-right transition hover:bg-slate-100 sm:block"
            >
              <p className="text-sm font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.role.name}</p>
            </Link>
            <Link
              href="/perfil"
              aria-label="Meu Perfil e Senha"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 sm:hidden"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{loggingOut ? "Saindo..." : "Sair"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          {mustChangeDefaultPassword && pathname !== "/perfil" ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-xs">
              <KeyRound
                className="mx-auto h-8 w-8 text-amber-600"
                aria-hidden="true"
              />
              <h2 className="mt-3 text-base font-bold text-amber-900">
                Troca de senha padrão obrigatória
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                Por segurança, altere sua senha padrão no primeiro acesso antes
                de navegar pelos demais módulos do sistema.
              </p>
              <Link
                href="/perfil"
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Alterar minha senha agora</span>
              </Link>
            </div>
          ) : (
            <>
              {mustChangeDefaultPassword ? (
                <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                  <KeyRound
                    className="h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <span>
                    Por política de segurança, altere sua senha padrão abaixo
                    para liberar o acesso completo aos demais módulos.
                  </span>
                </div>
              ) : null}
              {children}
            </>
          )}
        </main>
      </div>

      <WhatsNewModal
        userId={user.id}
        userPermissions={user.permissions}
        manualOpen={whatsNewOpen}
        onManualClose={() => setWhatsNewOpen(false)}
      />

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        items={commandPaletteItems}
      />
      </div>
    </ToastProvider>
  );
}
