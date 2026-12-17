"use client";

import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  RefreshCw,
  Search,
  Send,
  Unplug,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { formatDateTimePtBr } from "@/lib/date-format";

export interface MlConnectionSummary {
  id: number;
  sellerId: string;
  sellerNickname: string | null;
  siteId: string;
  active: boolean;
  lastSyncedAt: string | null;
}

export interface MlListingDTO {
  id: number;
  productId: number | null;
  externalItemId: string;
  variationId: string;
  title: string;
  sellerSku: string | null;
  gtin: string | null;
  listingTypeId: string | null;
  status: string;
  channelPrice: number;
  availableQuantity: number;
  permalink: string | null;
  lastSyncedAt: string;
}

interface ProductSimpleOption {
  id: number;
  sku: string;
  ean: string | null;
  name: string;
}

interface MercadoLivreClientProps {
  configured: boolean;
  redirectUri: string;
  webhookUrl: string;
  enableInventoryManagement: boolean;
  defaultIncludeStock: boolean;
  canManage: boolean;
  canPublish?: boolean;
  initialBanner: { type: "success" | "error"; text: string } | null;
  initialConnection: MlConnectionSummary | null;
  initialListings: MlListingDTO[];
  products: ProductSimpleOption[];
  priceByProductId: Record<number, number>;
  channelStockByProductId: Record<number, number>;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function MercadoLivreClient({
  configured,
  redirectUri,
  webhookUrl,
  enableInventoryManagement,
  defaultIncludeStock,
  canManage,
  canPublish = false,
  initialBanner,
  initialConnection,
  initialListings,
  products,
  priceByProductId,
  channelStockByProductId,
}: MercadoLivreClientProps) {
  const [connection, setConnection] =
    useState<MlConnectionSummary | null>(initialConnection);
  const [listings, setListings] = useState<MlListingDTO[]>(initialListings);
  const [searchTerm, setSearchTerm] = useState("");
  const [linkFilter, setLinkFilter] = useState<"all" | "linked" | "unlinked">(
    "all"
  );
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [includeStock, setIncludeStock] = useState(defaultIncludeStock);

  const [syncing, setSyncing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [disconnectConfirmOpen, setDisconnectConfirmOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(
    initialBanner?.type === "success" ? initialBanner.text : null
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(
    initialBanner?.type === "error" ? initialBanner.text : null
  );

  const filteredListings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return listings.filter((item) => {
      if (linkFilter === "linked" && item.productId === null) return false;
      if (linkFilter === "unlinked" && item.productId !== null) return false;
      if (!q) return true;
      return (
        item.externalItemId.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.sellerSku?.toLowerCase().includes(q) ?? false) ||
        (item.gtin?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [linkFilter, listings, searchTerm]);

  const linkedSelectedCount = useMemo(
    () =>
      listings.filter(
        (l) => selectedIds.includes(l.id) && l.productId !== null
      ).length,
    [listings, selectedIds]
  );

  function handleCopy(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    setCopiedUrl(label);
    setTimeout(() => setCopiedUrl(null), 2000);
  }

  async function handleSync() {
    setSyncing(true);
    setFeedback(null);
    setErrorBanner(null);

    try {
      const response = await fetch("/api/integrations/mercadolivre/sync", {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(
          data.error ?? "Não foi possível sincronizar os anúncios."
        );
        return;
      }

      setListings(data.listings);
      if (connection) {
        setConnection({
          ...connection,
          lastSyncedAt: data.lastSyncedAt,
        });
      }
      setFeedback(
        `Sincronização concluída: ${data.syncedCount} anúncio(s) lido(s), ${data.linkedCount} vinculado(s) automaticamente.`
      );
    } catch {
      setErrorBanner("Erro de conexão ao sincronizar anúncios do ML.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleLinkProduct(
    listingId: number,
    productId: number | null
  ) {
    setErrorBanner(null);
    try {
      const response = await fetch(
        `/api/integrations/mercadolivre/listings/${listingId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(data.error ?? "Erro ao vincular anúncio.");
        return;
      }
      setListings((prev) =>
        prev.map((l) => (l.id === listingId ? { ...l, productId } : l))
      );
    } catch {
      setErrorBanner("Erro de comunicação ao atualizar vínculo.");
    }
  }

  async function handlePublishSelected() {
    setPublishing(true);
    setFeedback(null);
    setErrorBanner(null);

    try {
      const response = await fetch("/api/integrations/mercadolivre/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingIds: selectedIds,
          includePrice: true,
          includeStock: enableInventoryManagement && includeStock,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(data.error ?? "Falha ao publicar anúncios.");
        return;
      }

      const succeededIds = new Set(
        (data.succeeded as Array<{ id: number }>).map((s) => s.id)
      );
      setListings((prev) =>
        prev.map((l) => {
          if (!succeededIds.has(l.id) || !l.productId) return l;
          const nextPrice = priceByProductId[l.productId];
          const nextStock =
            enableInventoryManagement && includeStock
              ? channelStockByProductId[l.productId]
              : undefined;
          return {
            ...l,
            channelPrice: nextPrice ?? l.channelPrice,
            availableQuantity: nextStock ?? l.availableQuantity,
          };
        })
      );

      setSelectedIds([]);
      setPublishConfirmOpen(false);
      if (data.failed.length > 0) {
        setErrorBanner(
          `Publicado(s): ${data.succeeded.length}. Falha(s): ${data.failed.length} — Ex.: ${data.failed[0].externalItemId}: ${data.failed[0].reason}`
        );
      } else {
        setFeedback(
          `${data.succeeded.length} anúncio(s) atualizado(s) diretamente no Mercado Livre!`
        );
      }
    } catch {
      setErrorBanner("Erro de comunicação ao publicar preços no Mercado Livre.");
    } finally {
      setPublishing(false);
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      const response = await fetch("/api/integrations/mercadolivre/status", {
        method: "DELETE",
      });
      if (response.ok) {
        setConnection(null);
        setListings([]);
        setSelectedIds([]);
        setDisconnectConfirmOpen(false);
        setFeedback("Conta do Mercado Livre desconectada.");
      }
    } finally {
      setDisconnecting(false);
    }
  }

  function toggleSelectAllVisible(checked: boolean) {
    if (!checked) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(filteredListings.map((l) => l.id));
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Link2 className="h-6 w-6 text-amber-500" aria-hidden="true" />
            <span>Integração Mercado Livre (API Oficial)</span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-300">
              BETA
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Conecte sua conta via OAuth 2.0 + PKCE, vincule anúncios MLB aos
            seus SKUs e publique preços{enableInventoryManagement ? " e saldos" : ""}{" "}
            com 1 clique.
          </p>
        </div>

        {canManage && connection ? (
          <div className="flex flex-wrap items-center gap-2">
            <IconHintButton
              onClick={handleSync}
              loading={syncing}
              hint="Sincronizar anúncios do Mercado Livre"
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              variant="primary"
              hintPosition="bottom"
            />
            <IconHintButton
              onClick={() => setDisconnectConfirmOpen(true)}
              hint="Desconectar conta"
              icon={<Unplug className="h-4 w-4" aria-hidden="true" />}
              variant="danger"
              hintPosition="bottom"
              hintAlign="right"
            />
          </div>
        ) : null}
      </div>

      {/* Card Status & Setup */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900">
                Status da Conexão
              </span>
              {connection ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Conectado: {connection.sellerNickname} (Seller #
                  {connection.sellerId})
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  Não conectado
                </span>
              )}
            </div>
            {connection?.lastSyncedAt ? (
              <p className="text-xs text-slate-500">
                Última sincronização:{" "}
                {formatDateTimePtBr(connection.lastSyncedAt)}
              </p>
            ) : null}
          </div>

          {canManage && configured ? (
            <a
              href="/api/integrations/mercadolivre/connect"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-xs font-bold text-slate-950 shadow-xs transition hover:bg-amber-300"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {connection
                  ? "Reconectar / Trocar Conta ML"
                  : "Conectar Conta Mercado Livre"}
              </span>
            </a>
          ) : null}
        </div>

        {/* Checklist de Configuração */}
        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">
              1. URL de Callback (Redirect URI no DevCenter ML)
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <code className="truncate font-mono text-[11px] text-slate-700">
                {redirectUri}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(redirectUri, "callback")}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>{copiedUrl === "callback" ? "Copiada!" : "Copiar"}</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">
              2. URL de Notificações (Webhooks ML — Tópicos items_prices / orders_v2)
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <code className="truncate font-mono text-[11px] text-slate-700">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(webhookUrl, "webhook")}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>{copiedUrl === "webhook" ? "Copiada!" : "Copiar"}</span>
              </button>
            </div>
          </div>
        </div>

        {!configured ? (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Configure as variáveis{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
              ML_CLIENT_ID
            </code>{" "}
            e{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
              ML_CLIENT_SECRET
            </code>{" "}
            (e opcionalmente{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
              ML_REDIRECT_URI
            </code>
            ) no ambiente para habilitar o botão de conexão OAuth.
          </div>
        ) : null}
      </div>

      {feedback ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          {feedback}
        </p>
      ) : null}

      {errorBanner ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {errorBanner}
        </p>
      ) : null}

      {/* Tabela de Anúncios */}
      {connection ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-56">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar MLB, título, SKU ou EAN..."
                  className="min-h-9 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-xs text-slate-900"
                />
              </div>

              <select
                value={linkFilter}
                onChange={(e) =>
                  setLinkFilter(
                    e.target.value as "all" | "linked" | "unlinked"
                  )
                }
                className="min-h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800"
              >
                <option value="all">Todos ({listings.length})</option>
                <option value="linked">Vinculados</option>
                <option value="unlinked">Sem vínculo SKU</option>
              </select>
            </div>

            {canPublish ? (
              <div className="flex flex-wrap items-center gap-3">
                {enableInventoryManagement ? (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={includeStock}
                      onChange={(e) => setIncludeStock(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    <span>Publicar também saldo (c/ buffer)</span>
                  </label>
                ) : null}

                <button
                  type="button"
                  disabled={linkedSelectedCount === 0 || publishing}
                  onClick={() => setPublishConfirmOpen(true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Publicar no ML ({linkedSelectedCount})
                  </span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  {canPublish ? (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Selecionar todos visíveis"
                        checked={
                          filteredListings.length > 0 &&
                          filteredListings.every((l) =>
                            selectedIds.includes(l.id)
                          )
                        }
                        onChange={(e) =>
                          toggleSelectAllVisible(e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                    </th>
                  ) : null}
                  <th className="px-4 py-3">Anúncio (MLB)</th>
                  <th className="px-4 py-3">Vínculo SKU PrecificaHub</th>
                  <th className="px-4 py-3 text-right">Preço no ML</th>
                  <th className="px-4 py-3 text-right">Preço PrecificaHub</th>
                  <th className="px-4 py-3 text-right">Estoque ML</th>
                  {enableInventoryManagement ? (
                    <th className="px-4 py-3 text-right">Canal (Local)</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredListings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={
                        canPublish
                          ? enableInventoryManagement
                            ? 7
                            : 6
                          : enableInventoryManagement
                            ? 6
                            : 5
                      }
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      Nenhum anúncio sincronizado ainda. Clique no ícone de
                      sincronizar acima para buscar seus anúncios do Mercado
                      Livre.
                    </td>
                  </tr>
                ) : (
                  filteredListings.map((item) => {
                    const internalPrice =
                      item.productId !== null
                        ? priceByProductId[item.productId]
                        : undefined;
                    const priceDiff =
                      internalPrice && internalPrice > 0
                        ? Number((internalPrice - item.channelPrice).toFixed(2))
                        : null;
                    const localStock =
                      item.productId !== null
                        ? channelStockByProductId[item.productId]
                        : undefined;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        {canPublish ? (
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${item.externalItemId}`}
                              checked={selectedIds.includes(item.id)}
                              onChange={(e) => {
                                setSelectedIds((prev) =>
                                  e.target.checked
                                    ? [...prev, item.id]
                                    : prev.filter((id) => id !== item.id)
                                );
                              }}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                          </td>
                        ) : null}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-indigo-700">
                              {item.externalItemId}
                            </span>
                            {item.variationId ? (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                Var. {item.variationId}
                              </span>
                            ) : null}
                            {item.permalink ? (
                              <a
                                href={item.permalink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-slate-400 hover:text-indigo-600"
                                title="Abrir anúncio no Mercado Livre"
                              >
                                <ExternalLink
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                            ) : null}
                          </div>
                          <p className="max-w-xs truncate text-xs font-medium text-slate-900">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            SKU canal: {item.sellerSku ?? "—"} • EAN:{" "}
                            {item.gtin ?? "—"}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <select
                            disabled={!canManage}
                            value={
                              item.productId !== null
                                ? String(item.productId)
                                : ""
                            }
                            onChange={(e) =>
                              handleLinkProduct(
                                item.id,
                                e.target.value ? Number(e.target.value) : null
                              )
                            }
                            className="min-h-9 max-w-60 rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 disabled:bg-slate-100"
                          >
                            <option value="">Sem vínculo</option>
                            {products.map((p) => (
                              <option key={p.id} value={String(p.id)}>
                                {p.sku} — {p.name}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-800">
                          {formatCurrency(item.channelPrice)}
                        </td>

                        <td className="px-4 py-3 text-right tabular-nums">
                          {internalPrice && internalPrice > 0 ? (
                            <div>
                              <span className="font-semibold text-indigo-700">
                                {formatCurrency(internalPrice)}
                              </span>
                              {priceDiff !== null &&
                              Math.abs(priceDiff) >= 0.01 ? (
                                <span
                                  className={`block text-[10px] font-semibold ${
                                    priceDiff > 0
                                      ? "text-emerald-700"
                                      : "text-amber-700"
                                  }`}
                                >
                                  {priceDiff > 0 ? "+" : ""}
                                  {formatCurrency(priceDiff)}
                                </span>
                              ) : (
                                <span className="block text-[10px] text-slate-400">
                                  Igual ao ML
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Sem preço salvo
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {item.availableQuantity}
                        </td>

                        {enableInventoryManagement ? (
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                            {localStock !== undefined ? localStock : "—"}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={publishConfirmOpen}
        title="Publicar preços no Mercado Livre"
        message={`Você está prestes a atualizar ${linkedSelectedCount} anúncio(s) diretamente na sua conta do Mercado Livre${
          enableInventoryManagement && includeStock
            ? " (preço + estoque disponível com buffer)"
            : " (somente preço)"
        }. Deseja continuar?`}
        confirmLabel="Confirmar publicação"
        loading={publishing}
        onClose={() => setPublishConfirmOpen(false)}
        onConfirm={handlePublishSelected}
      />

      <ConfirmDialog
        open={disconnectConfirmOpen}
        title="Desconectar Mercado Livre"
        message="Tem certeza que deseja remover a conexão atual e os tokens OAuth armazenados? Os preços salvos na calculadora não serão alterados."
        confirmLabel="Desconectar"
        loading={disconnecting}
        onClose={() => setDisconnectConfirmOpen(false)}
        onConfirm={handleDisconnect}
      />
    </div>
  );
}
