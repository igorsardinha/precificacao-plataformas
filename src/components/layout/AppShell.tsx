"use client";

import {
  BadgePercent,
  BarChart3,
  Calculator,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Palette,
  ShieldCheck,
  Store,
  Table2,
  Tags,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { AuthUser } from "@/lib/auth";
import type { BrandingSettingsDTO } from "@/lib/branding";
import { hasPermission, type PermissionCode } from "@/lib/permissions";

interface NavItem {
  href: string;
  label: string;
  permissions: PermissionCode[];
  icon:
    | "dashboard"
    | "reports"
    | "calculator"
    | "pricing-tables"
    | "pricing-options"
    | "products"
    | "negotiations"
    | "platforms"
    | "users"
    | "roles"
    | "settings";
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
        href: "/produtos/negociacoes",
        label: "Condições Comerciais",
        permissions: ["negotiations:view"],
        icon: "negotiations",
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
        href: "/configuracoes",
        label: "Personalização",
        permissions: ["settings:view"],
        icon: "settings",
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
    case "calculator":
      return <Calculator className="h-4 w-4" aria-hidden="true" />;
    case "pricing-tables":
      return <Table2 className="h-4 w-4" aria-hidden="true" />;
    case "pricing-options":
      return <Tags className="h-4 w-4" aria-hidden="true" />;
    case "products":
      return <Package className="h-4 w-4" aria-hidden="true" />;
    case "negotiations":
      return <BadgePercent className="h-4 w-4" aria-hidden="true" />;
    case "platforms":
      return <Store className="h-4 w-4" aria-hidden="true" />;
    case "users":
      return <Users className="h-4 w-4" aria-hidden="true" />;
    case "roles":
      return <ShieldCheck className="h-4 w-4" aria-hidden="true" />;
    case "settings":
      return <Palette className="h-4 w-4" aria-hidden="true" />;
  }
}

export function AppShell({
  user,
  branding,
  children,
}: {
  user: AuthUser;
  branding: BrandingSettingsDTO;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  function toggleGroup(groupId: string) {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  }

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      item.permissions.every((perm) => hasPermission(user.permissions, perm))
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

  const sidebarContent = (
    <div
      className="flex h-full flex-col"
      style={{
        backgroundColor: branding.sidebarBgColor,
        color: branding.sidebarTextColor,
      }}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link href="/" className="flex min-w-0 items-center gap-3">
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
          <div className="min-w-0">
            <span className="block truncate text-sm font-bold tracking-tight">
              {branding.companyName}
            </span>
            <span className="block truncate text-[11px] opacity-70">
              {branding.companySubtitle}
            </span>
          </div>
        </Link>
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
        className="flex-1 space-y-4 overflow-y-auto p-3"
      >
        {visibleNavGroups.map((group) => {
          const isCollapsed = Boolean(collapsedGroups[group.id]);

          return (
            <div key={group.id}>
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

              {!isCollapsed ? (
                <div
                  id={`nav-group-${group.id}`}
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
                        onClick={() => setMobileMenuOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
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
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl bg-white/10 px-3.5 py-3">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs opacity-70">{user.email}</p>
          <span
            className="mt-2 inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium text-white"
            style={{ backgroundColor: branding.primaryColor }}
          >
            {user.role.name}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Drawer Mobile */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] shrink-0">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="truncate text-sm font-medium text-slate-600">
              {branding.headerTitle}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.role.name}</p>
            </div>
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

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
