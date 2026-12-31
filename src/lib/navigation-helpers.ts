export interface BreadcrumbSegment {
  label: string;
  href?: string;
}

export interface CommandPaletteEntry {
  id: string;
  title: string;
  subtitle: string;
  group: "Telas" | "Manual";
  href: string;
  keywords?: readonly string[];
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function resolveBreadcrumbsForPath(
  pathname: string
): BreadcrumbSegment[] {
  const path = pathname.replace(/\/+$/, "") || "/";

  if (path === "/") return [{ label: "Dashboard" }];
  if (path.startsWith("/relatorios")) {
    return [{ label: "Visão Geral", href: "/" }, { label: "Relatórios do Gestor" }];
  }
  if (path.startsWith("/financeiro/ponto-equilibrio")) {
    return [
      { label: "Visão Geral", href: "/" },
      { label: "Equilíbrio & Curva ABC" },
    ];
  }
  if (path.startsWith("/ia")) {
    return [{ label: "Visão Geral", href: "/" }, { label: "Copiloto IA" }];
  }
  if (path.startsWith("/calculadora")) {
    return [{ label: "Precificação" }, { label: "Calculadora" }];
  }
  if (path.startsWith("/precificacao/matriz")) {
    return [{ label: "Precificação" }, { label: "Matriz Comparativa" }];
  }
  if (path.startsWith("/precificacao/tabelas")) {
    return [{ label: "Precificação" }, { label: "Tabelas Criadas" }];
  }
  if (path.startsWith("/precificacao/tipos")) {
    return [{ label: "Precificação" }, { label: "Tipos de Precificação" }];
  }
  if (path.startsWith("/precificacao/historico")) {
    return [{ label: "Precificação" }, { label: "Histórico de Preços" }];
  }
  if (/^\/plataformas\/[^/]+\/frete/.test(path)) {
    return [
      { label: "Plataformas", href: "/plataformas" },
      { label: "Tabelas de Frete" },
    ];
  }
  if (/^\/plataformas\/[^/]+\/taxas/.test(path)) {
    return [
      { label: "Plataformas", href: "/plataformas" },
      { label: "Tabelas de Taxas" },
    ];
  }
  if (path.startsWith("/plataformas")) {
    return [{ label: "Precificação" }, { label: "Plataformas" }];
  }
  if (path.startsWith("/produtos/negociacoes")) {
    return [{ label: "Catálogo" }, { label: "Condições Comerciais" }];
  }
  if (path.startsWith("/produtos")) {
    return [{ label: "Catálogo" }, { label: "Produtos" }];
  }
  if (path.startsWith("/estoque")) {
    return [{ label: "Catálogo" }, { label: "Estoque" }];
  }
  if (path.startsWith("/integracoes/mercadolivre")) {
    return [{ label: "Integrações" }, { label: "Mercado Livre" }];
  }
  if (path.startsWith("/usuarios")) {
    return [{ label: "Administração" }, { label: "Usuários" }];
  }
  if (path.startsWith("/perfis")) {
    return [{ label: "Administração" }, { label: "Perfis e Permissões" }];
  }
  if (path.startsWith("/parametros")) {
    return [{ label: "Administração" }, { label: "Parâmetros" }];
  }
  if (path.startsWith("/configuracoes")) {
    return [{ label: "Administração" }, { label: "Personalização" }];
  }
  if (path.startsWith("/auditoria")) {
    return [{ label: "Administração" }, { label: "Auditoria" }];
  }
  if (path.startsWith("/perfil")) {
    return [{ label: "Conta" }, { label: "Meu Perfil" }];
  }
  if (path.startsWith("/manual")) {
    return [{ label: "Ajuda" }, { label: "Manual de Uso" }];
  }

  return [{ label: "Dashboard", href: "/" }];
}

export function filterCommandPaletteItems(
  items: readonly CommandPaletteEntry[],
  query: string,
  maxResults = 16
): CommandPaletteEntry[] {
  const needle = normalizeText(query);
  if (!needle) {
    return items.slice(0, maxResults);
  }

  const matches = items.filter((item) => {
    const haystack = normalizeText(
      [item.title, item.subtitle, item.group, item.href, ...(item.keywords ?? [])].join(
        " "
      )
    );
    return haystack.includes(needle);
  });

  return matches.slice(0, maxResults);
}
