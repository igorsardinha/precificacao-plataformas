import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  compactPlatformMetricsForAi,
  compactPriceCliffOpportunitiesForAi,
  compactProductRowsForAi,
  detectAiProvider,
  formatAiStreamErrorMessage,
  resolveAiModelId,
  resolveLanguageModel,
} from "@/lib/ai-config";
import { loadAiOperationalContext } from "@/lib/ai-data-server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { resolveFeeForPrice } from "@/lib/fees";
import { summarizePriceCliffOpportunities } from "@/lib/price-cliff-optimizer";
import { calculatePricingRow, suggestSalePrice } from "@/lib/pricing";
import { resolvePlatformShippingCost } from "@/lib/shipping";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("ai:use");
    if (auth.response) return auth.response;

    const providerStatus = detectAiProvider();
    if (!providerStatus.configured) {
      return NextResponse.json(
        {
          code: "AI_NOT_CONFIGURED",
          error:
            "Chave de IA não configurada. Defina GOOGLE_GENERATIVE_AI_API_KEY (gratuita no Google AI Studio) ou AI_GATEWAY_API_KEY para conversar com o Copiloto.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const messages = (body?.messages ?? []) as UIMessage[];
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "Envie ao menos uma mensagem para o Copiloto." },
        { status: 400 }
      );
    }

    const context = await loadAiOperationalContext();
    const {
      sysParams,
      products,
      platforms,
      report,
      stockSummaries,
      priceCliffOpportunities,
      diagnostics,
    } = context;

    if (!sysParams.enableAiCopilot) {
      return NextResponse.json(
        { error: "O Copiloto de IA está desativado nos Parâmetros do Sistema." },
        { status: 400 }
      );
    }

    const systemPrompt = [
      "Você é o Copiloto de Precificação do PrecificaHub, especialista em marketplaces brasileiros (Mercado Livre, Shopee, TikTok Shop).",
      "Responda sempre em português do Brasil (pt-BR), de forma clara, objetiva e numérica.",
      "NUNCA invente preços, margens, custos ou estoques. Use sempre as ferramentas disponíveis para consultar o catálogo e simular valores exatos.",
      `Parâmetros globais atuais: imposto (${sysParams.taxBaseMode === "sale" ? "sobre venda" : "sobre custo"}) ${sysParams.defaultTaxRateOnCost}%, margem baixa < ${sysParams.lowMarginThreshold}%, frete cubado ${sysParams.useVolumetricWeight ? "ativo" : "desativado"}, gestão de estoque ${sysParams.enableInventoryManagement ? "ativa" : "desativada"}.`,
    ].join(" ");

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "ai",
      summary: `Consultou o Copiloto IA (${providerStatus.label} — ${resolveAiModelId(sysParams.aiModel)}).`,
      details: { messageCount: messages.length, provider: providerStatus.provider },
      request,
    });

    const canUseOptimizer = hasPermission(auth.user.permissions, "ai:optimizer");

    const recentMessages = messages.slice(-12);

    const result = streamText({
      model: resolveLanguageModel(sysParams.aiModel),
      system: systemPrompt,
      messages: await convertToModelMessages(recentMessages),
      maxRetries: 1,
      stopWhen: isStepCount(5),
      tools: {
        get_executive_summary: tool({
          description:
            "Retorna KPIs gerais da operação, métricas por plataforma e diagnósticos atuais de margem, concorrência e estoque.",
          inputSchema: z.object({}),
          execute: async () => {
            const cliffSummary = summarizePriceCliffOpportunities(
              priceCliffOpportunities
            );
            return {
              summary: report.summary,
              platformMetrics: compactPlatformMetricsForAi(
                report.platformMetrics
              ),
              priceCliffSummary: canUseOptimizer
                ? {
                    totalCount: cliffSummary.totalCount,
                    lowerPriceCount: cliffSummary.lowerPriceCount,
                    raisePriceCount: cliffSummary.raisePriceCount,
                    totalPotentialGainPerUnit:
                      cliffSummary.totalPotentialGainPerUnit,
                    bestOpportunity: cliffSummary.bestOpportunity
                      ? compactPriceCliffOpportunitiesForAi([
                          cliffSummary.bestOpportunity,
                        ])[0]
                      : null,
                  }
                : null,
              diagnostics: {
                score: diagnostics.score,
                summaryText: diagnostics.summaryText,
                counts: diagnostics.counts,
                findings: diagnostics.findings.map((f) => ({
                  severity: f.severity,
                  category: f.category,
                  title: f.title,
                  description: f.description,
                  metricValue: f.metricValue,
                })),
              },
            };
          },
        }),

        analyze_price_cliff_opportunities: tool({
          description:
            "Retorna automaticamente produtos onde vender um pouco mais barato ou mais caro aumenta o lucro líquido em R$ por causa de degraus reais nas tabelas de taxas (Shopee, TikTok etc.) ou frete (Mercado Livre).",
          inputSchema: z.object({
            platformName: z
              .string()
              .optional()
              .describe("Filtra pelo nome da plataforma (ex.: Shopee, Mercado Livre)"),
            direction: z
              .enum(["all", "lower_price", "raise_price"])
              .default("all")
              .describe(
                "all = todos, lower_price = vender mais barato e lucrar mais, raise_price = subir levemente para sair de faixa ruim"
              ),
            limit: z.number().int().min(1).max(20).default(10),
          }),
          execute: async ({ platformName, direction, limit }) => {
            if (!canUseOptimizer) {
              return {
                error:
                  "Seu perfil não possui permissão para o Otimizador de Degraus (ai:optimizer).",
              };
            }
            const pFilter = platformName?.trim().toLowerCase() ?? "";
            const filtered = priceCliffOpportunities.filter((opp) => {
              if (direction !== "all" && opp.direction !== direction) {
                return false;
              }
              if (
                pFilter &&
                !opp.platformName.toLowerCase().includes(pFilter)
              ) {
                return false;
              }
              return true;
            });

            const cliffSummary = summarizePriceCliffOpportunities(filtered);
            return {
              summary: {
                totalCount: cliffSummary.totalCount,
                lowerPriceCount: cliffSummary.lowerPriceCount,
                raisePriceCount: cliffSummary.raisePriceCount,
                totalPotentialGainPerUnit:
                  cliffSummary.totalPotentialGainPerUnit,
              },
              opportunities: compactPriceCliffOpportunitiesForAi(
                filtered.slice(0, limit)
              ),
            };
          },
        }),

        search_products_and_margins: tool({
          description:
            "Busca produtos por SKU, nome, marca ou filtra por situação de margem (negative, low, healthy) ou concorrência.",
          inputSchema: z.object({
            query: z.string().optional().describe("SKU, EAN, nome ou marca"),
            status: z
              .enum(["all", "negative", "low", "healthy"])
              .default("all"),
            platformName: z.string().optional(),
            limit: z.number().int().min(1).max(20).default(10),
          }),
          execute: async ({ query, status, platformName, limit }) => {
            const q = query?.trim().toLowerCase() ?? "";
            const pFilter = platformName?.trim().toLowerCase() ?? "";

            const matchedRows = report.productRows
              .filter((r) => {
                if (status !== "all" && r.status !== status) return false;
                if (
                  pFilter &&
                  !r.platformName.toLowerCase().includes(pFilter)
                ) {
                  return false;
                }
                if (!q) return true;
                return (
                  r.sku.toLowerCase().includes(q) ||
                  r.productName.toLowerCase().includes(q) ||
                  (r.brand?.toLowerCase().includes(q) ?? false) ||
                  (r.ean?.toLowerCase().includes(q) ?? false)
                );
              })
              .slice(0, limit);

            const catalogMatches = q
              ? products
                  .filter(
                    (p) =>
                      p.sku.toLowerCase().includes(q) ||
                      p.name.toLowerCase().includes(q) ||
                      (p.brand?.toLowerCase().includes(q) ?? false)
                  )
                  .slice(0, limit)
                  .map((p) => ({
                    sku: p.sku,
                    name: p.name,
                    effectiveCostPrice: p.effectiveCostPrice,
                    competitorPrice: p.competitorPrice,
                    minMarginPercent: p.minMarginPercent,
                    isKit: p.isKit,
                  }))
              : [];

            return {
              pricedMatches: compactProductRowsForAi(matchedRows),
              catalogMatches,
            };
          },
        }),

        simulate_product_pricing: tool({
          description:
            "Simula exatamente o preço de venda, taxas variáveis, frete e lucro líquido de um SKU em uma plataforma (opcionalmente definindo novo preço ou margem alvo).",
          inputSchema: z.object({
            sku: z.string().describe("SKU exato ou parcial do produto"),
            platformName: z
              .string()
              .describe("Nome da plataforma (ex.: Shopee, Mercado Livre, TikTok Shop)"),
            salePrice: z
              .number()
              .positive()
              .optional()
              .describe("Preço de venda a testar (R$)"),
            targetMarginPercent: z
              .number()
              .optional()
              .describe("Ou margem líquida alvo (%) para sugerir o preço ideal"),
          }),
          execute: async ({
            sku,
            platformName,
            salePrice,
            targetMarginPercent,
          }) => {
            const skuLower = sku.trim().toLowerCase();
            const product = products.find(
              (p) =>
                p.sku.toLowerCase() === skuLower ||
                p.sku.toLowerCase().includes(skuLower)
            );
            if (!product) {
              return { error: `Produto com SKU "${sku}" não encontrado.` };
            }

            const platLower = platformName.trim().toLowerCase();
            const platform = platforms.find(
              (p) =>
                p.name.toLowerCase().includes(platLower) ||
                p.slug.toLowerCase().includes(platLower)
            );
            if (!platform) {
              return { error: `Plataforma "${platformName}" não encontrada.` };
            }

            const feeTableEntity = platform.feeTables?.[0] ?? null;
            const feeTable = feeTableEntity
              ? { meta: feeTableEntity, rules: feeTableEntity.rules }
              : null;

            const standardShipping =
              platform.shippingTables.find(
                (t) => t.active && t.shippingType !== "frete_gratis_opcional"
              ) ??
              platform.shippingTables[0] ??
              null;

            const resolveFreightAt = (price: number) => {
              if (!standardShipping) return 0;
              const lookup = resolvePlatformShippingCost({
                standardTable: {
                  meta: standardShipping,
                  rules: standardShipping.rules,
                },
                optionalFreeShippingTable: null,
                offerOptionalFreeShipping: false,
                freeShippingOverrides: {
                  mandatoryThreshold: sysParams.freeShippingMandatoryThreshold,
                  minCost: sysParams.freeShippingMinCost,
                },
                input: {
                  price,
                  weightKg: product.weight,
                  widthCm: product.width,
                  lengthCm: product.length,
                  heightCm: product.height,
                  useVolumetricWeight: sysParams.useVolumetricWeight,
                  volumetricDivisor: sysParams.volumetricDivisor,
                },
              });
              return lookup.matched && lookup.finalCost !== null
                ? lookup.finalCost
                : 0;
            };

            let testedPrice = salePrice ?? 0;
            if (targetMarginPercent !== undefined) {
              const suggested = suggestSalePrice({
                pricingMode: "margin",
                costPrice: product.effectiveCostPrice,
                targetValue: targetMarginPercent,
                commissionRate: platform.commissionRate,
                fixedFee: platform.fixedFee,
                feeTable,
                taxRateOnCost: sysParams.defaultTaxRateOnCost,
                taxBaseMode: sysParams.taxBaseMode,
                fallbackFreight: 0,
                roundingMode: sysParams.priceRoundingMode,
                resolveFreight: standardShipping
                  ? (candidate) => resolveFreightAt(candidate)
                  : undefined,
              });
              if (suggested === null) {
                return {
                  error:
                    "Não foi possível atingir essa margem alvo com as taxas e custos atuais.",
                };
              }
              testedPrice = suggested;
            }

            if (testedPrice <= 0) {
              return {
                error:
                  "Informe um salePrice positivo ou um targetMarginPercent para simular.",
              };
            }

            const freight = resolveFreightAt(testedPrice);
            const feeBreakdown = feeTable
              ? resolveFeeForPrice(feeTable, testedPrice)
              : null;
            const calc = calculatePricingRow({
              costPrice: product.effectiveCostPrice,
              salePrice: testedPrice,
              commissionRate: platform.commissionRate,
              fixedFee: platform.fixedFee,
              feeTable,
              freight,
              taxRateOnCost: sysParams.defaultTaxRateOnCost,
              taxBaseMode: sysParams.taxBaseMode,
            });

            return {
              sku: product.sku,
              productName: product.name,
              platform: platform.name,
              feeTableUsed: feeTableEntity?.name ?? "Taxa simples da plataforma",
              shippingTableUsed: standardShipping?.name ?? "Sem tabela de frete",
              feeDetails: feeBreakdown?.summaryLabel ?? null,
              result: calc,
            };
          },
        }),

        get_inventory_alerts: tool({
          description:
            "Lista SKUs sem estoque ou abaixo do estoque mínimo (quando a Gestão de Estoque está habilitada).",
          inputSchema: z.object({}),
          execute: async () => {
            if (!sysParams.enableInventoryManagement) {
              return {
                enabled: false,
                message:
                  "A Gestão de Estoque está desativada nos Parâmetros do Sistema.",
              };
            }
            const critical = stockSummaries.filter(
              (s) => s.status !== "healthy"
            );
            return {
              enabled: true,
              criticalCount: critical.length,
              items: critical.slice(0, 20).map((s) => ({
                sku: s.sku,
                name: s.name,
                isKit: s.isKit,
                onHand: s.onHand,
                reserved: s.reserved,
                available: s.available,
                minStock: s.minStock,
                status: s.status,
                limitingComponentSku: s.limitingComponentSku,
              })),
            };
          },
        }),
      },
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        onError: formatAiStreamErrorMessage,
      }),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível processar a solicitação do Copiloto IA."
    );
  }
}
