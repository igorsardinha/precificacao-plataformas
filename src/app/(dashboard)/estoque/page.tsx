import { Boxes, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { InventoryClient } from "@/components/inventory/InventoryClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { loadInventorySnapshot } from "@/lib/inventory-server";
import { hasPermission } from "@/lib/permissions";
import { loadStockCountSessions } from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function EstoquePage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "inventory:view")) {
    return (
      <AccessDenied
        title="Acesso restrito ao Estoque"
        description="Seu perfil não possui permissão para visualizar a gestão de estoque."
      />
    );
  }

  const systemParameters = await getSystemParameters();
  if (!systemParameters.enableInventoryManagement) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Boxes className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Gestão de Estoque desativada
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          O parâmetro global &ldquo;Usar Gestão de Estoque&rdquo; está
          desativado nas configurações do sistema (ideal quando um ERP externo
          controla os saldos).
        </p>
        {hasPermission(user.permissions, "parameters:view") ? (
          <Link
            href="/parametros"
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Ativar em Parâmetros</span>
          </Link>
        ) : null}
      </div>
    );
  }

  const [snapshot, countSessions] = await Promise.all([
    loadInventorySnapshot(),
    loadStockCountSessions(),
  ]);

  return (
    <InventoryClient
      initialWarehouses={snapshot.warehouses}
      initialBalances={snapshot.balances}
      initialMovements={snapshot.movements}
      initialSummaries={snapshot.summaries}
      initialCountSessions={countSessions}
      canManage={hasPermission(user.permissions, "inventory:manage")}
      canImport={hasPermission(user.permissions, "inventory:import")}
      canCount={hasPermission(user.permissions, "inventory:count")}
      autoUpdateCostWithCmp={systemParameters.autoUpdateCostWithCmp}
    />
  );
}
