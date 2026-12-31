import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashPassword, verifyPassword } from "../src/lib/password";
import {
  ALL_PERMISSION_CODES,
  hasAnyPermission,
  hasPermission,
} from "../src/lib/permissions";
import {
  calculateVolumetricWeight,
  changePasswordSchema,
  companyBrandingSchema,
  feeRuleSchema,
  feeTableCreateSchema,
  feeTablePresetSchema,
  platformSchema,
  pricingCategoryCreateSchema,
  pricingCategoryUpdateSchema,
  pricingTableSaveSchema,
  productSchema,
  roleSchema,
  shippingRuleSchema,
  shippingTableCopySchema,
  shippingTableCreateSchema,
  slugify,
  specialNegotiationCreateSchema,
  stockMovementCreateSchema,
  stockCountApplySchema,
  stockCountCreateSchema,
  stockCountMobileItemSchema,
  systemParametersSchema,
  userCreateSchema,
  warehouseCreateSchema,
} from "../src/lib/validators";
import { buildMercadoLivreSeedTables } from "../src/lib/mercadolivre-shipping-data";
import {
  buildNegotiationTemplateXlsx,
  parseCurrencyValue,
  parseNegotiationSpreadsheet,
} from "../src/lib/negotiation-import";
import {
  buildProductTemplateXlsx,
  parseProductSpreadsheet,
} from "../src/lib/product-import";
import {
  findShippingCost,
  resolvePlatformShippingCost,
} from "../src/lib/shipping";
import { calculateKitTotals, suggestKitSku } from "../src/lib/kits";
import { resolveProductCost } from "../src/lib/product-cost";
import {
  applyPriceRounding,
  calculatePricingRow,
  suggestSalePrice,
  suggestSalePriceForMargin,
} from "../src/lib/pricing";
import { buildManagerReport } from "../src/lib/manager-reports";
import { chunkArray } from "../src/lib/db-batch";
import {
  DEFAULT_BRANDING,
  buildBrandingCssVarMap,
  buildBrandingCssVariables,
  buildPrimaryScale,
} from "../src/lib/branding";
import { formatDatePtBr, formatDateTimePtBr } from "../src/lib/date-format";
import { isSessionCookieSecure } from "../src/lib/cookie-config";
import { evaluateRateLimitState } from "../src/lib/rate-limit";
import { sanitizeAuditDetails } from "../src/lib/audit";
import { isValidCronAuthorization } from "../src/lib/maintenance";
import { buildHeaderNotifications } from "../src/lib/notifications";
import {
  analyzeSinglePriceCliff,
  findPriceCliffOpportunities,
  formatPriceCliffNotificationDescription,
  summarizePriceCliffOpportunities,
} from "../src/lib/price-cliff-optimizer";
import {
  evaluatePricingTableStaleness,
  recalculatePricingTableItems,
} from "../src/lib/pricing-table-health";
import { buildSkuPlatformMatrix } from "../src/lib/comparison-matrix";
import {
  getDefaultVisibleColumnIds,
  parseStoredColumnIds,
  toggleColumnId,
} from "../src/lib/table-columns";
import { resolveFeeForPrice } from "../src/lib/fees";
import {
  getFeePresetById,
  toFeeTableCalculationInput,
} from "../src/lib/fee-presets";
import {
  buildKitDeductionPlan,
  computeEffectiveStockSummary,
  computeKitAvailableStock,
  computeWeightedAverageCost,
} from "../src/lib/inventory";
import {
  buildInventoryTemplateCsv,
  buildInventoryTemplateXlsx,
  parseInventorySpreadsheet,
} from "../src/lib/inventory-import";
import {
  buildStockCountReconciliation,
  generateStockCountToken,
  hashStockCountToken,
  isMobileUserAgent,
  matchScannedBarcodeToProduct,
} from "../src/lib/stock-count";
import {
  compactPlatformMetricsForAi,
  compactProductRowsForAi,
  detectAiProvider,
  extractGoogleModelName,
  formatAiStreamErrorMessage,
} from "../src/lib/ai-config";
import { normalizeAiModel } from "../src/lib/system-parameters-shared";
import {
  filterManualFaqs,
  filterManualSections,
  MANUAL_CATEGORIES,
  MANUAL_FAQS,
  MANUAL_SECTIONS,
  resolveManualSectionForPath,
} from "../src/lib/manual-content";
import {
  buildPriceHistoryChartPoints,
  buildPriceHistorySummary,
  computeHistoryDelta,
} from "../src/lib/price-history";
import {
  calculateBreakEvenAndAbc,
  salesEstimateKey,
} from "../src/lib/break-even-abc";
import {
  monthlyFixedCostCreateSchema,
  salesEstimatesBatchSchema,
} from "../src/lib/validators";
import {
  filterCommandPaletteItems,
  resolveBreadcrumbsForPath,
} from "../src/lib/navigation-helpers";
import { buildPrismaDatasourceUrl } from "../src/lib/prisma-url";
import { buildDeterministicDiagnostics } from "../src/lib/ai-diagnostics";
import { decryptSecret, encryptSecret } from "../src/lib/crypto-tokens";
import {
  buildMlAuthUrl,
  generatePkcePair,
  matchListingToProduct,
} from "../src/lib/mercadolivre-utils";
import {
  LATEST_RELEASE_ID,
  LATEST_RELEASE_ITEMS,
  RELEASE_HISTORY,
  getWhatsNewStorageKey,
  shouldAutoOpenWhatsNew,
  type WhatsNewItem,
} from "../src/lib/whats-new";

describe("Segurança de senha (scrypt)", () => {
  it("gera hashes distintos com salt único e valida corretamente", () => {
    const hashA = hashPassword("Admin@123");
    const hashB = hashPassword("Admin@123");

    assert.notEqual(hashA, hashB);
    assert.equal(verifyPassword("Admin@123", hashA), true);
    assert.equal(verifyPassword("Admin@123", hashB), true);
    assert.equal(verifyPassword("SenhaErrada", hashA), false);
    assert.equal(verifyPassword("Admin@123", "invalido"), false);
  });
});

describe("Controle de permissões (RBAC)", () => {
  it("verifica permissão única e lista de permissões", () => {
    const perms = ["dashboard:view", "products:view", "products:create"];
    assert.equal(hasPermission(perms, "products:view"), true);
    assert.equal(hasPermission(perms, "products:delete"), false);
    assert.equal(
      hasAnyPermission(perms, ["roles:view", "products:create"]),
      true
    );
    assert.equal(
      hasAnyPermission(perms, ["users:delete", "roles:delete"]),
      false
    );
    assert.equal(ALL_PERMISSION_CODES.length, 58);
    assert.ok(ALL_PERMISSION_CODES.includes("reports:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("history:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("finance:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("finance:manage"));
    assert.ok(ALL_PERMISSION_CODES.includes("finance:estimates"));
    assert.ok(ALL_PERMISSION_CODES.includes("calculator:simulate_ads"));
    assert.ok(ALL_PERMISSION_CODES.includes("ai:optimizer"));
    assert.ok(ALL_PERMISSION_CODES.includes("manual:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("calculator:edit"));
    assert.ok(ALL_PERMISSION_CODES.includes("pricing_tables:create"));
    assert.ok(ALL_PERMISSION_CODES.includes("shipping:manage"));
    assert.ok(ALL_PERMISSION_CODES.includes("fees:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("fees:manage"));
    assert.ok(ALL_PERMISSION_CODES.includes("negotiations:import"));
    assert.ok(ALL_PERMISSION_CODES.includes("products:import"));
    assert.ok(ALL_PERMISSION_CODES.includes("settings:edit"));
    assert.ok(ALL_PERMISSION_CODES.includes("parameters:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("parameters:edit"));
    assert.ok(ALL_PERMISSION_CODES.includes("inventory:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("inventory:manage"));
    assert.ok(ALL_PERMISSION_CODES.includes("inventory:import"));
    assert.ok(ALL_PERMISSION_CODES.includes("inventory:count"));
    assert.ok(ALL_PERMISSION_CODES.includes("ai:use"));
    assert.ok(ALL_PERMISSION_CODES.includes("integrations:view"));
    assert.ok(ALL_PERMISSION_CODES.includes("integrations:manage"));
    assert.ok(ALL_PERMISSION_CODES.includes("integrations:publish"));
    assert.ok(ALL_PERMISSION_CODES.includes("audit:view"));
  });
});

describe("Validadores de Produto e Cubagem", () => {
  it("valida cadastro mínimo de produto com SKU, nome, peso e dimensões", () => {
    const parsed = productSchema.parse({
      sku: " SKU-100 ",
      ean: " 7891000000018 ",
      name: "Kit Organizador",
      weight: "0.45",
      width: 12,
      length: 20,
      height: 10,
    });

    assert.equal(parsed.sku, "SKU-100");
    assert.equal(parsed.ean, "7891000000018");
    assert.equal(parsed.name, "Kit Organizador");
    assert.equal(parsed.weight, 0.45);
    assert.equal(calculateVolumetricWeight(12, 20, 10), 0.4);

    const parsedEmptyEan = productSchema.parse({
      sku: "SKU-101",
      ean: "   ",
      name: "Produto Sem EAN",
      weight: 0.5,
      width: 10,
      length: 10,
      height: 5,
    });
    assert.equal(parsedEmptyEan.ean, null);

    const invalidEan = productSchema.safeParse({
      sku: "SKU-102",
      ean: "789@INVALIDO",
      name: "Produto EAN Inválido",
      weight: 0.5,
      width: 10,
      length: 10,
      height: 5,
    });
    assert.equal(invalidEan.success, false);

    // Peso obrigatório, medidas opcionais
    const withoutDimensions = productSchema.parse({
      sku: "SKU-ONLY-WEIGHT",
      name: "Produto Apenas com Peso",
      weight: 0.75,
      width: "",
      length: null,
    });
    assert.equal(withoutDimensions.weight, 0.75);
    assert.equal(withoutDimensions.width, null);
    assert.equal(withoutDimensions.length, null);
    assert.equal(withoutDimensions.height, undefined);
    assert.equal(
      calculateVolumetricWeight(
        withoutDimensions.width,
        withoutDimensions.length,
        withoutDimensions.height
      ),
      0
    );
  });

  it("rejeita SKU vazio ou dimensões menores/iguais a zero", () => {
    assert.throws(() =>
      productSchema.parse({
        sku: "  ",
        name: "Produto Teste",
        weight: 1,
        width: 10,
        length: 10,
        height: 10,
      })
    );

    assert.throws(() =>
      productSchema.parse({
        sku: "SKU-1",
        name: "Produto Teste",
        weight: 0,
        width: 10,
        length: 10,
        height: 10,
      })
    );

    assert.throws(() =>
      productSchema.parse({
        sku: "SKU-1",
        name: "Produto Teste",
        weight: 1,
        width: -5,
        length: 10,
        height: 10,
      })
    );
  });
});

describe("Validadores de Plataformas, Usuários e Perfis", () => {
  it("valida criação de N plataformas e normalização de slug", () => {
    assert.equal(slugify("Mercado Livre Full"), "mercado-livre-full");

    const parsed = platformSchema.parse({
      name: "TikTok Shop",
      commissionRate: 6.5,
      fixedFee: 2.0,
      color: "#0f172a",
    });

    assert.equal(parsed.name, "TikTok Shop");
    assert.equal(parsed.commissionRate, 6.5);
    assert.equal(parsed.fixedFee, 2.0);
    assert.equal(parsed.active, true);
  });

  it("rejeita comissão acima de 100% ou taxa fixa negativa", () => {
    assert.throws(() =>
      platformSchema.parse({
        name: "Shopee",
        commissionRate: 120,
        fixedFee: 4,
      })
    );

    assert.throws(() =>
      platformSchema.parse({
        name: "Shopee",
        commissionRate: 20,
        fixedFee: -1,
      })
    );
  });

  it("valida criação de usuário e perfil", () => {
    const user = userCreateSchema.parse({
      name: "Operador",
      email: "OP@Empresa.com",
      password: "Password@123",
      roleId: "role_1",
    });
    assert.equal(user.email, "op@empresa.com");

    const role = roleSchema.parse({
      name: "Analista Comercial",
      permissionCodes: ["dashboard:view", "products:view"],
    });
    assert.equal(role.permissionCodes.length, 2);
  });
});

describe("Tabelas de Frete Mercado Livre (ajuda/40538)", () => {
  it("gera matriz padrão (240 regras) e frete grátis opcional (30 regras) com valores exatos", () => {
    const tables = buildMercadoLivreSeedTables();
    assert.equal(tables.length, 2);

    const standard = tables[0];
    const optionalFree = tables[1];

    assert.equal(standard.slug, "produtos-novos-padrao");
    assert.equal(standard.rules.length, 240);
    assert.equal(standard.rules[0].cost, 5.65);
    assert.equal(standard.rules[standard.rules.length - 1].cost, 262.85);

    assert.equal(optionalFree.slug, "produtos-novos-frete-gratis-opcional");
    assert.equal(optionalFree.rules.length, 30);
    assert.equal(optionalFree.rules[0].cost, 12.95);
    assert.equal(optionalFree.rules[optionalFree.rules.length - 1].cost, 167.05);
  });

  it("calcula frete respeitando fronteiras de peso, preço, cubagem e teto de 50% abaixo de R$ 19", () => {
    const [standard] = buildMercadoLivreSeedTables();
    const rulesWithIds = standard.rules.map((rule, index) => ({
      id: index + 1,
      ...rule,
    }));
    const meta = { capHalfPriceBelow: standard.capHalfPriceBelow };

    // Produto R$ 10,00 e 0,25 kg: tabela é 5,65, mas teto de 50% limita a R$ 5,00
    const capped = findShippingCost(meta, rulesWithIds, {
      price: 10,
      weightKg: 0.25,
    });
    assert.equal(capped.matched, true);
    assert.equal(capped.baseCost, 5.65);
    assert.equal(capped.finalCost, 5.0);
    assert.equal(capped.cappedByHalfPrice, true);

    // Fronteira R$ 18,99 e exatamente 0,3 kg -> 5,65 sem corte
    const border1899 = findShippingCost(meta, rulesWithIds, {
      price: 18.99,
      weightKg: 0.3,
    });
    assert.equal(border1899.finalCost, 5.65);
    assert.equal(border1899.cappedByHalfPrice, false);

    // Fronteira R$ 19,00 e 0,301 kg (cai em 0,3 a 0,5 kg) -> 6,95
    const border1900 = findShippingCost(meta, rulesWithIds, {
      price: 19.0,
      weightKg: 0.301,
    });
    assert.equal(border1900.finalCost, 6.95);

    // Fronteira R$ 79,00 e 0,3 kg -> 12,95
    const border79 = findShippingCost(meta, rulesWithIds, {
      price: 79.0,
      weightKg: 0.3,
    });
    assert.equal(border79.finalCost, 12.95);

    // A partir de R$ 200 e peso > 150 kg -> 262,85
    const heavy = findShippingCost(meta, rulesWithIds, {
      price: 250.0,
      weightKg: 150.5,
    });
    assert.equal(heavy.finalCost, 262.85);

    // Cubagem maior que peso real: 30x30x30 / 6000 = 4,5 kg (cai em 4 a 5 kg)
    // Preço R$ 200 -> 32,45
    const volumetric = findShippingCost(meta, rulesWithIds, {
      price: 200,
      weightKg: 0.2,
      widthCm: 30,
      lengthCm: 30,
      heightCm: 30,
    });
    assert.equal(volumetric.volumetricWeightKg, 4.5);
    assert.equal(volumetric.consideredWeightKg, 4.5);
    assert.equal(volumetric.finalCost, 32.45);
  });

  it("valida schemas de tabela de frete e faixa de custo", () => {
    const table = shippingTableCreateSchema.parse({
      name: "Tabela Especial",
      shippingType: "padrao",
      capHalfPriceBelow: "19",
    });
    assert.equal(table.capHalfPriceBelow, 19);

    const rule = shippingRuleSchema.parse({
      weightMinKg: 0,
      weightMaxKg: "",
      priceMin: 200,
      priceMax: null,
      cost: 262.85,
    });
    assert.equal(rule.weightMaxKg, null);
    assert.equal(rule.priceMax, null);
    assert.equal(rule.cost, 262.85);

    assert.throws(() =>
      shippingRuleSchema.parse({
        weightMinKg: 5,
        weightMaxKg: 3,
        priceMin: 0,
        priceMax: 18.99,
        cost: 6.65,
      })
    );
  });
});

describe("Negociações Especiais e Importação de Planilha", () => {
  it("interpreta valores monetários em formatos BR e internacional", () => {
    assert.equal(parseCurrencyValue("R$ 1.250,50"), 1250.5);
    assert.equal(parseCurrencyValue("29,90"), 29.9);
    assert.equal(parseCurrencyValue("15.5"), 15.5);
    assert.equal(parseCurrencyValue(42.3), 42.3);
    assert.equal(parseCurrencyValue(0), null);
    assert.equal(parseCurrencyValue("-10,00"), null);
    assert.equal(parseCurrencyValue("abc"), null);
  });

  it("faz parsing de planilha CSV com BOM e ponto-e-vírgula", async () => {
    const csv =
      "\uFEFFSKU;Preço de Compra;Fornecedor;Observações\r\n" +
      "SKU-001;\"R$ 24,90\";Fornecedor Alfa;Lote especial\r\n" +
      "SKU-002;0;Fornecedor Beta;Inválido\r\n";

    const rows = await parseNegotiationSpreadsheet(
      Buffer.from(csv, "utf-8"),
      "negociacoes.csv"
    );

    assert.equal(rows.length, 2);
    assert.equal(rows[0].sku, "SKU-001");
    assert.equal(rows[0].purchasePrice, 24.9);
    assert.equal(rows[0].supplier, "Fornecedor Alfa");
    assert.equal(rows[0].notes, "Lote especial");
    assert.equal(rows[0].parseError, null);

    assert.equal(rows[1].sku, "SKU-002");
    assert.equal(rows[1].purchasePrice, null);
    assert.ok(rows[1].parseError);
  });

  it("faz round-trip completo de geração e leitura de planilha .xlsx", async () => {
    const xlsxBuffer = await buildNegotiationTemplateXlsx([
      {
        sku: "SKU-001",
        purchasePrice: 19.75,
        supplier: "Distribuidora X",
        notes: "Promoção Q4",
      },
      {
        sku: "SKU-002",
        purchasePrice: 33.4,
        supplier: "Distribuidora Y",
      },
    ]);

    const rows = await parseNegotiationSpreadsheet(
      xlsxBuffer,
      "modelo-negociacoes.xlsx"
    );

    assert.equal(rows.length, 2);
    assert.equal(rows[0].sku, "SKU-001");
    assert.equal(rows[0].purchasePrice, 19.75);
    assert.equal(rows[0].supplier, "Distribuidora X");
    assert.equal(rows[0].notes, "Promoção Q4");
    assert.equal(rows[0].parseError, null);

    assert.equal(rows[1].sku, "SKU-002");
    assert.equal(rows[1].purchasePrice, 33.4);
  });

  it("valida schema de cadastro direto de negociação especial", () => {
    const parsed = specialNegotiationCreateSchema.parse({
      productId: 1,
      purchasePrice: "22.50",
      supplier: "Fornecedor Teste",
      validFrom: "2026-12-01",
      validUntil: "2026-12-31",
    });
    assert.equal(parsed.productId, 1);
    assert.equal(parsed.purchasePrice, 22.5);
    assert.equal(parsed.deactivatePrevious, true);

    assert.throws(() =>
      specialNegotiationCreateSchema.parse({
        productId: 1,
        purchasePrice: 0,
      })
    );

    assert.throws(() =>
      specialNegotiationCreateSchema.parse({
        productId: 1,
        purchasePrice: 20,
        validFrom: "2026-12-15",
        validUntil: "2026-12-01",
      })
    );
  });
});

describe("Produtos Kit e Composição de Novo SKU", () => {
  it("sugere SKU de kit e calcula soma de peso e dimensões", () => {
    assert.equal(
      suggestKitSku([{ sku: "SKU-001", quantity: 3 }]),
      "KIT-SKU-001-X3"
    );
    assert.equal(
      suggestKitSku([
        { sku: "SKU-001", quantity: 2 },
        { sku: "SKU-002", quantity: 1 },
      ]),
      "KIT-2XSKU-001-SKU-002"
    );

    const totals = calculateKitTotals([
      { weight: 0.18, width: 10, length: 12, height: 4.5, quantity: 2 },
      { weight: 0.42, width: 14, length: 18, height: 6, quantity: 1 },
    ]);

    assert.equal(totals.totalUnits, 3);
    assert.equal(totals.weight, 0.78);
    assert.equal(totals.width, 14);
    assert.equal(totals.length, 18);
    assert.equal(totals.height, 15);
  });

  it("valida criação de kit com componentes únicos e rejeita kit vazio ou duplicado", () => {
    const validKit = productSchema.parse({
      sku: "KIT-DUO-01",
      name: "Kit 2 Fones + 1 Suporte",
      weight: 0.78,
      width: 14,
      length: 18,
      height: 15,
      isKit: true,
      kitItems: [
        { componentProductId: 1, quantity: 2 },
        { componentProductId: 2, quantity: 1 },
      ],
    });

    assert.equal(validKit.isKit, true);
    assert.equal(validKit.kitItems.length, 2);

    assert.throws(() =>
      productSchema.parse({
        sku: "KIT-VAZIO",
        name: "Kit Sem Itens",
        weight: 1,
        width: 10,
        length: 10,
        height: 10,
        isKit: true,
        kitItems: [],
      })
    );

    assert.throws(() =>
      productSchema.parse({
        sku: "KIT-DUP",
        name: "Kit Duplicado",
        weight: 1,
        width: 10,
        length: 10,
        height: 10,
        isKit: true,
        kitItems: [
          { componentProductId: 1, quantity: 1 },
          { componentProductId: 1, quantity: 2 },
        ],
      })
    );
  });
});

describe("Preço de Custo e Aplicação de Negociação Especial", () => {
  it("aplica negociação especial ativa vigente sobre o custo base", () => {
    const refDate = new Date("2026-12-09T12:00:00.000Z");

    // Sem negociação -> custo base
    const base = resolveProductCost(
      { costPrice: 35, isKit: false, specialNegotiations: [] },
      refDate
    );
    assert.equal(base.costPrice, 35);
    assert.equal(base.effectiveCostPrice, 35);
    assert.equal(base.costSource, "base");

    // Negociação ativa vigente -> sobrepõe custo base
    const negotiated = resolveProductCost(
      {
        costPrice: 35,
        isKit: false,
        specialNegotiations: [
          {
            purchasePrice: 24.9,
            active: true,
            validFrom: new Date("2026-12-01T00:00:00.000Z"),
            validUntil: new Date("2026-12-31T00:00:00.000Z"),
          },
        ],
      },
      refDate
    );
    assert.equal(negotiated.effectiveCostPrice, 24.9);
    assert.equal(negotiated.activeNegotiationPrice, 24.9);
    assert.equal(negotiated.costSource, "negotiation");

    // Negociação expirada -> volta para custo base
    const expired = resolveProductCost(
      {
        costPrice: 35,
        isKit: false,
        specialNegotiations: [
          {
            purchasePrice: 20.0,
            active: true,
            validFrom: null,
            validUntil: new Date("2026-12-08T00:00:00.000Z"),
          },
        ],
      },
      refDate
    );
    assert.equal(expired.effectiveCostPrice, 35);
    assert.equal(expired.costSource, "base");
  });

  it("aplica negociação direta no kit ou soma dos componentes negociados", () => {
    const refDate = new Date("2026-12-09T12:00:00.000Z");

    // Kit sem negociação direta, com componente negociado
    const kitFromComp = resolveProductCost(
      {
        costPrice: 94.5,
        isKit: true,
        specialNegotiations: [],
        kitItems: [
          {
            quantity: 2,
            componentCostPrice: 35,
            componentNegotiations: [
              {
                purchasePrice: 25,
                active: true,
                validFrom: null,
                validUntil: null,
              },
            ],
          },
          {
            quantity: 1,
            componentCostPrice: 24.5,
            componentNegotiations: [],
          },
        ],
      },
      refDate
    );
    assert.equal(kitFromComp.effectiveCostPrice, 74.5);
    assert.equal(kitFromComp.costSource, "kit_components");

    // Kit com negociação direta tem prioridade sobre os componentes
    const kitDirect = resolveProductCost(
      {
        costPrice: 94.5,
        isKit: true,
        specialNegotiations: [
          {
            purchasePrice: 69.9,
            active: true,
            validFrom: null,
            validUntil: null,
          },
        ],
        kitItems: [
          {
            quantity: 2,
            componentCostPrice: 35,
            componentNegotiations: [
              {
                purchasePrice: 25,
                active: true,
                validFrom: null,
                validUntil: null,
              },
            ],
          },
        ],
      },
      refDate
    );
    assert.equal(kitDirect.effectiveCostPrice, 69.9);
    assert.equal(kitDirect.costSource, "negotiation");
  });

  it("valida costPrice em productSchema e soma costPrice em calculateKitTotals", () => {
    const valid = productSchema.parse({
      sku: "SKU-CUSTO",
      name: "Produto com Custo",
      costPrice: "42.75",
      weight: 0.5,
      width: 10,
      length: 10,
      height: 10,
    });
    assert.equal(valid.costPrice, 42.75);

    assert.throws(() =>
      productSchema.parse({
        sku: "SKU-NEG",
        name: "Produto Negativo",
        costPrice: -1,
        weight: 0.5,
        width: 10,
        length: 10,
        height: 10,
      })
    );

    const kitTotals = calculateKitTotals([
      {
        weight: 0.2,
        width: 10,
        length: 10,
        height: 5,
        costPrice: 25,
        quantity: 2,
      },
      {
        weight: 0.3,
        width: 12,
        length: 15,
        height: 4,
        costPrice: 15.5,
        quantity: 1,
      },
    ]);
    assert.equal(kitTotals.costPrice, 65.5);
  });
});

describe("Calculadora de Precificação", () => {
  it("calcula exatamente TAXA, L. BRUTO, LUCRO LÍQ. e % LUCRO", () => {
    // Valor VENDA = 100, Custo = 35, Comissão = 16%, Taxa Fixa = 6, Frete = 14.95
    // Taxa = 100 * 0.16 + 6 = 22.00
    // L. BRUTO = 100 - 35 - 22 - 14.95 = 28.05
    // Imposto s/ custo (10%) = 35 * 0.10 = 3.50
    // LUCRO LÍQ. = 28.05 - 3.50 = 24.55
    // % LUCRO = (24.55 / 100) * 100 = 24.55%
    const row = calculatePricingRow({
      costPrice: 35,
      salePrice: 100,
      commissionRate: 16,
      fixedFee: 6,
      freight: 14.95,
    });

    assert.equal(row.feeValue, 22);
    assert.equal(row.freightValue, 14.95);
    assert.equal(row.grossProfit, 28.05);
    assert.equal(row.taxOnCostValue, 3.5);
    assert.equal(row.netProfit, 24.55);
    assert.equal(row.profitMarginPercent, 24.55);

    // Preço zero retorna zeros sem divisão por zero
    const zeroSale = calculatePricingRow({
      costPrice: 35,
      salePrice: 0,
      commissionRate: 16,
      fixedFee: 6,
      freight: 14.95,
    });
    assert.equal(zeroSale.feeValue, 0);
    assert.equal(zeroSale.freightValue, 0);
    assert.equal(zeroSale.profitMarginPercent, 0);

    // Prejuízo negativo preservado
    const loss = calculatePricingRow({
      costPrice: 50,
      salePrice: 60,
      commissionRate: 20,
      fixedFee: 5,
      freight: 10,
    });
    // Taxa = 17, L. Bruto = 60 - 50 - 17 - 10 = -17, Lucro Liq = -17 - 5 = -22
    assert.equal(loss.grossProfit, -17);
    assert.equal(loss.netProfit, -22);
    assert.equal(loss.profitMarginPercent, -36.67);
  });

  it("sugere Valor VENDA para margem alvo com tabela real de frete do Mercado Livre", () => {
    const [mlStandard] = buildMercadoLivreSeedTables();
    const rulesWithIds = mlStandard.rules.map((rule, idx) => ({
      id: idx + 1,
      ...rule,
    }));

    const suggested = suggestSalePriceForMargin({
      costPrice: 35,
      targetMarginPercent: 20,
      commissionRate: 16,
      fixedFee: 0,
      taxRateOnCost: 10,
      shippingTable: {
        meta: { capHalfPriceBelow: mlStandard.capHalfPriceBelow },
        rules: rulesWithIds,
        weightKg: 0.18,
        widthCm: 10,
        lengthCm: 12,
        heightCm: 4.5,
      },
    });

    assert.ok(suggested !== null && suggested > 70);

    const lookup = findShippingCost(
      { capHalfPriceBelow: mlStandard.capHalfPriceBelow },
      rulesWithIds,
      {
        price: suggested!,
        weightKg: 0.18,
        widthCm: 10,
        lengthCm: 12,
        heightCm: 4.5,
      }
    );
    const verified = calculatePricingRow({
      costPrice: 35,
      salePrice: suggested!,
      commissionRate: 16,
      fixedFee: 0,
      freight: lookup.finalCost ?? 0,
    });

    assert.ok(Math.abs(verified.profitMarginPercent - 20) <= 0.05);
  });

  it("aplica regra de frete grátis obrigatório >= R$ 79 e piso R$ 12,95 quando opcional < R$ 79", () => {
    const [mlStandard, mlOptional] = buildMercadoLivreSeedTables();
    const standardBundle = {
      meta: {
        capHalfPriceBelow: mlStandard.capHalfPriceBelow,
        minCost: mlStandard.minCost,
        freeShippingMandatoryFrom: mlStandard.freeShippingMandatoryFrom,
      },
      rules: mlStandard.rules.map((r, i) => ({ id: i + 1, ...r })),
    };
    const optionalBundle = {
      meta: {
        capHalfPriceBelow: mlOptional.capHalfPriceBelow,
        minCost: mlOptional.minCost,
        freeShippingMandatoryFrom: mlOptional.freeShippingMandatoryFrom,
      },
      rules: mlOptional.rules.map((r, i) => ({ id: i + 1000, ...r })),
    };

    // 1. Produto >= R$ 79,00 -> frete grátis obrigatório (>= 12.95)
    const mandatory79 = resolvePlatformShippingCost({
      standardTable: standardBundle,
      optionalFreeShippingTable: optionalBundle,
      offerOptionalFreeShipping: false,
      input: { price: 79, weightKg: 0.2 },
    });
    assert.equal(mandatory79.freeShippingStatus, "mandatory");
    assert.equal(mandatory79.finalCost, 12.95);

    const mandatory120 = resolvePlatformShippingCost({
      standardTable: standardBundle,
      optionalFreeShippingTable: optionalBundle,
      offerOptionalFreeShipping: true,
      input: { price: 120, weightKg: 0.2 },
    });
    assert.equal(mandatory120.freeShippingStatus, "mandatory");
    assert.equal(mandatory120.finalCost, 16.95);

    // 2. Produto R$ 10,00 SEM frete grátis opcional -> usa teto 50% (R$ 5,00)
    const withoutOptional = resolvePlatformShippingCost({
      standardTable: standardBundle,
      optionalFreeShippingTable: optionalBundle,
      offerOptionalFreeShipping: false,
      input: { price: 10, weightKg: 0.2 },
    });
    assert.equal(withoutOptional.freeShippingStatus, "optional_disabled");
    assert.equal(withoutOptional.finalCost, 5.0);
    assert.equal(withoutOptional.cappedByHalfPrice, true);

    // 3. Produto R$ 10,00 COM frete grátis opcional -> SEM teto 50% e piso R$ 12,95
    const withOptional10 = resolvePlatformShippingCost({
      standardTable: standardBundle,
      optionalFreeShippingTable: optionalBundle,
      offerOptionalFreeShipping: true,
      input: { price: 10, weightKg: 0.2 },
    });
    assert.equal(withOptional10.freeShippingStatus, "optional_enabled");
    assert.equal(withOptional10.finalCost, 12.95);
    assert.equal(withOptional10.cappedByHalfPrice, false);

    // 4. Produto pesado (2,5 kg) R$ 50,00 COM frete grátis opcional -> R$ 16,45
    const heavyOptional = resolvePlatformShippingCost({
      standardTable: standardBundle,
      optionalFreeShippingTable: optionalBundle,
      offerOptionalFreeShipping: true,
      input: { price: 50, weightKg: 2.5 },
    });
    assert.equal(heavyOptional.freeShippingStatus, "optional_enabled");
    assert.equal(heavyOptional.finalCost, 16.45);

    // 5. Regra fictícia abaixo de minCost (R$ 8,00) é elevada ao piso R$ 12,95
    const floored = findShippingCost(
      {
        capHalfPriceBelow: null,
        minCost: 12.95,
        freeShippingMandatoryFrom: 79,
      },
      [
        {
          id: 1,
          weightMinKg: 0,
          weightMaxKg: 0.3,
          priceMin: 0,
          priceMax: 78.99,
          cost: 8.0,
        },
      ],
      { price: 10, weightKg: 0.2 }
    );
    assert.equal(floored.finalCost, 12.95);
    assert.equal(floored.flooredByMinCost, true);

    // 6. suggestSalePriceForMargin converge com resolveFreight e frete grátis opcional
    const suggested = suggestSalePriceForMargin({
      costPrice: 15,
      targetMarginPercent: 20,
      commissionRate: 16,
      fixedFee: 0,
      taxRateOnCost: 10,
      resolveFreight: (candidatePrice) => {
        const res = resolvePlatformShippingCost({
          standardTable: standardBundle,
          optionalFreeShippingTable: optionalBundle,
          offerOptionalFreeShipping: true,
          input: { price: candidatePrice, weightKg: 0.2 },
        });
        return res.finalCost;
      },
    });
    assert.ok(suggested !== null);
    const verified = calculatePricingRow({
      costPrice: 15,
      salePrice: suggested!,
      commissionRate: 16,
      fixedFee: 0,
      freight: 12.95,
    });
    assert.ok(Math.abs(verified.profitMarginPercent - 20) <= 0.05);
  });

  it("valida schema de tabela de precificação salva nomeada", () => {
    const valid = pricingTableSaveSchema.safeParse({
      name: "Campanha Mercado Livre — Dezembro",
      description: "Simulação com margem alvo de 20%",
      platformId: 1,
      shippingTableId: 2,
      tableTypeId: 1,
      pricingTypeId: 2,
      commissionRate: 16,
      fixedFee: 6,
      taxRateOnCost: 10,
      defaultFreight: 0,
      targetMargin: 20,
      enableOtherAdditions: true,
      otherAdditionsType: "percent",
      defaultOtherAdditions: 2.5,
      enableOtherDiscounts: true,
      otherDiscountsType: "fixed",
      defaultOtherDiscounts: 4,
      syncPlatformPrices: true,
      items: [
        {
          productId: 10,
          salePrice: 89.9,
          customFreight: null,
          offerOptionalFreeShipping: true,
          otherAdditions: 3,
          otherDiscounts: 5,
        },
      ],
    });
    assert.equal(valid.success, true);

    const shortName = pricingTableSaveSchema.safeParse({
      name: "A",
      platformId: 1,
      commissionRate: 16,
      fixedFee: 0,
      taxRateOnCost: 10,
      defaultFreight: 0,
      targetMargin: 20,
      items: [],
    });
    assert.equal(shortName.success, false);

    const invalidCommission = pricingTableSaveSchema.safeParse({
      name: "Tabela Inválida",
      platformId: 1,
      commissionRate: 105,
      fixedFee: 0,
      taxRateOnCost: 10,
      defaultFreight: 0,
      targetMargin: 20,
      items: [],
    });
    assert.equal(invalidCommission.success, false);
  });

  it("valida schemas de Tipo de Tabela e Tipo de Precificação", () => {
    const validTableType = pricingCategoryCreateSchema.safeParse({
      kind: "table_type",
      name: "Black Friday 2026",
      active: true,
    });
    assert.equal(validTableType.success, true);

    const validPricingType = pricingCategoryCreateSchema.safeParse({
      kind: "pricing_type",
      name: "Full Premium",
    });
    assert.equal(validPricingType.success, true);

    const emptyName = pricingCategoryCreateSchema.safeParse({
      kind: "table_type",
      name: "A",
    });
    assert.equal(emptyName.success, false);

    const validRename = pricingCategoryUpdateSchema.safeParse({
      kind: "pricing_type",
      name: "Clássico Atualizado",
    });
    assert.equal(validRename.success, true);

    const emptyUpdate = pricingCategoryUpdateSchema.safeParse({
      kind: "table_type",
    });
    assert.equal(emptyUpdate.success, false);
  });

  it("calcula e sugere preço com Outros Acréscimos e Outros Descontos (R$ e %)", () => {
    // 1. Modo misto: Acréscimo 5% + Desconto fixo R$ 4,00
    // Venda 100 - Custo 40 - Taxa 10 (10%) - Frete 10 - Acréscimo 5 (5%) - Desconto 4 = L. Bruto 31
    // Imposto s/ custo 10% (4) -> Lucro Líq. 27 (27%)
    const calc = calculatePricingRow({
      costPrice: 40,
      salePrice: 100,
      commissionRate: 10,
      fixedFee: 0,
      freight: 10,
      taxRateOnCost: 10,
      otherAdditions: 5,
      otherAdditionsType: "percent",
      otherDiscounts: 4,
      otherDiscountsType: "fixed",
    });
    assert.equal(calc.otherAdditionsValue, 5);
    assert.equal(calc.otherDiscountsValue, 4);
    assert.equal(calc.grossProfit, 31);
    assert.equal(calc.netProfit, 27);
    assert.equal(calc.profitMarginPercent, 27);

    // 2. Sugestão de preço para 20% com Acréscimo R$ 3,00 + Desconto 2%
    const suggested = suggestSalePriceForMargin({
      costPrice: 40,
      targetMarginPercent: 20,
      commissionRate: 12,
      fixedFee: 2,
      taxRateOnCost: 10,
      fallbackFreight: 10,
      otherAdditions: 3,
      otherAdditionsType: "fixed",
      otherDiscounts: 2,
      otherDiscountsType: "percent",
    });
    assert.ok(suggested !== null);
    const verified = calculatePricingRow({
      costPrice: 40,
      salePrice: suggested!,
      commissionRate: 12,
      fixedFee: 2,
      freight: 10,
      taxRateOnCost: 10,
      otherAdditions: 3,
      otherAdditionsType: "fixed",
      otherDiscounts: 2,
      otherDiscountsType: "percent",
    });
    assert.ok(Math.abs(verified.profitMarginPercent - 20) <= 0.05);
  });
});

describe("Importação de Produtos com EAN", () => {
  it("faz parsing de planilha CSV BR com EAN-13, custo e dimensões", async () => {
    const csv =
      "\uFEFFSKU;EAN;Nome;Preco de Custo;Peso (kg);Largura (cm);Comprimento (cm);Altura (cm)\r\n" +
      "SKU-IMP-1;7891000000018;Produto Importado A;42,90;0,350;12,5;18;8\r\n" +
      "SKU-IMP-2;;Produto Sem EAN e Sem Medidas;19,50;0,200;;;\r\n";

    const rows = await parseProductSpreadsheet(
      Buffer.from(csv, "utf8"),
      "produtos.csv"
    );
    assert.equal(rows.length, 2);
    assert.equal(rows[0].sku, "SKU-IMP-1");
    assert.equal(rows[0].ean, "7891000000018");
    assert.equal(rows[0].costPrice, 42.9);
    assert.equal(rows[0].weight, 0.35);
    assert.equal(rows[0].width, 12.5);
    assert.equal(rows[0].parseError, null);
    assert.equal(rows[1].ean, null);
    assert.equal(rows[1].weight, 0.2);
    assert.equal(rows[1].width, null);
    assert.equal(rows[1].length, null);
    assert.equal(rows[1].height, null);
    assert.equal(rows[1].parseError, null);
  });

  it("faz round-trip completo do modelo de produtos em .xlsx", async () => {
    const buffer = await buildProductTemplateXlsx([
      {
        sku: "SKU-XLS-01",
        ean: "7899876543210",
        name: "Teclado Compacto",
        costPrice: 89.9,
        weight: 0.62,
        width: 32,
        length: 14,
        height: 4,
      },
    ]);

    const parsed = await parseProductSpreadsheet(buffer, "modelo-produtos.xlsx");
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].sku, "SKU-XLS-01");
    assert.equal(parsed[0].ean, "7899876543210");
    assert.equal(parsed[0].name, "Teclado Compacto");
    assert.equal(parsed[0].costPrice, 89.9);
    assert.equal(parsed[0].weight, 0.62);
    assert.equal(parsed[0].parseError, null);
  });
});

describe("Relatórios do Gestor e Indicadores do Dashboard", () => {
  it("agrega margens por plataforma, avalia tabelas salvas, condições comerciais e alertas de auditoria", () => {
    const now = new Date("2026-12-09T12:00:00Z");

    const products = [
      {
        id: 1,
        sku: "SKU-HEALTHY",
        ean: "7891000000018",
        name: "Produto Saudável",
        brand: null,
        category: null,
        supplier: null,
        weight: 0.4,
        width: 10,
        length: 12,
        height: 5,
        costPrice: 30,
        competitorPrice: null,
        minMarginPercent: null,
        effectiveCostPrice: 20,
        costSource: "negotiation" as const,
        isKit: false,
        kitItems: [],
        activeNegotiationPrice: 20,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 2,
        sku: "SKU-NEG",
        ean: null,
        name: "Kit Prejuízo",
        brand: null,
        category: null,
        supplier: null,
        weight: 0.8,
        width: null,
        length: null,
        height: null,
        costPrice: 50,
        competitorPrice: null,
        minMarginPercent: null,
        effectiveCostPrice: 50,
        costSource: "kit_components" as const,
        isKit: true,
        kitItems: [],
        activeNegotiationPrice: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 3,
        sku: "SKU-ZERO",
        ean: "7891000000032",
        name: "Produto Sem Preço e Custo Zero",
        brand: null,
        category: null,
        supplier: null,
        weight: 0.2,
        width: null,
        length: null,
        height: null,
        costPrice: 0,
        competitorPrice: null,
        minMarginPercent: null,
        effectiveCostPrice: 0,
        costSource: "base" as const,
        isKit: false,
        kitItems: [],
        activeNegotiationPrice: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const platforms = [
      {
        id: 10,
        name: "Mercado Livre",
        slug: "mercado-livre",
        color: "#eab308",
        commissionRate: 12,
        fixedFee: 6,
        notes: null,
        active: true,
        shippingTableCount: 0,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        shippingTables: [],
      },
      {
        id: 20,
        name: "Shopee",
        slug: "shopee",
        color: "#f97316",
        commissionRate: 14,
        fixedFee: 4,
        notes: null,
        active: true,
        shippingTableCount: 0,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        shippingTables: [],
      },
    ];

    const savedPrices = [
      {
        id: 101,
        productId: 1,
        platformId: 10,
        shippingTableId: null,
        salePrice: 100,
        customFreight: 15,
        offerOptionalFreeShipping: false,
        updatedAt: "2026-12-08T00:00:00.000Z",
      },
      {
        id: 102,
        productId: 2,
        platformId: 10,
        shippingTableId: null,
        salePrice: 60,
        customFreight: 12,
        offerOptionalFreeShipping: false,
        updatedAt: "2026-12-08T00:00:00.000Z",
      },
    ];

    const pricingTables = [
      {
        id: 50,
        name: "Campanha Natal ML",
        description: null,
        platformId: 10,
        platform: {
          id: 10,
          name: "Mercado Livre",
          slug: "mercado-livre",
          color: "#eab308",
        },
        shippingTableId: null,
        shippingTableName: null,
        tableTypeId: 1,
        tableTypeName: "Campanha",
        pricingTypeId: 1,
        pricingTypeName: "Clássico",
        commissionRate: 12,
        fixedFee: 6,
        taxRateOnCost: 10,
        defaultFreight: 10,
        pricingMode: "margin" as const,
        targetMargin: 20,
        enableOtherAdditions: true,
        otherAdditionsType: "percent" as const,
        defaultOtherAdditions: 5,
        enableOtherDiscounts: true,
        otherDiscountsType: "fixed" as const,
        defaultOtherDiscounts: 4,
        createdByName: "Admin",
        itemCount: 1,
        items: [
          {
            id: 501,
            productId: 1,
            salePrice: 100,
            snapshotCostPrice: 20,
            customFreight: 10,
            offerOptionalFreeShipping: false,
            otherAdditions: null,
            otherDiscounts: null,
          },
        ],
        createdAt: "2026-12-08T00:00:00.000Z",
        updatedAt: "2026-12-08T00:00:00.000Z",
      },
    ];

    const negotiations = [
      {
        id: 301,
        productId: 1,
        product: {
          id: 1,
          sku: "SKU-HEALTHY",
          ean: "7891000000018",
          name: "Produto Saudável",
          costPrice: 30,
        },
        purchasePrice: 20,
        supplier: "Fornecedor Alfa",
        notes: null,
        validFrom: "2026-12-01",
        validUntil: "2026-12-15",
        active: true,
        source: "manual",
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 302,
        productId: 2,
        product: {
          id: 2,
          sku: "SKU-NEG",
          ean: null,
          name: "Kit Prejuízo",
          costPrice: 50,
        },
        purchasePrice: 40,
        supplier: "Fornecedor Beta",
        notes: null,
        validFrom: "2026-11-01",
        validUntil: "2026-11-30",
        active: true,
        source: "manual",
        createdAt: "2026-11-01T00:00:00.000Z",
        updatedAt: "2026-11-01T00:00:00.000Z",
      },
    ];

    const report = buildManagerReport({
      products,
      platforms,
      savedPrices,
      pricingTables,
      negotiations,
      lowMarginThreshold: 15,
      expiringDaysWindow: 15,
      now,
    });

    // Cobertura e catálogo
    assert.equal(report.summary.totalProducts, 3);
    assert.equal(report.summary.simpleProductsCount, 2);
    assert.equal(report.summary.kitsCount, 1);
    assert.equal(report.summary.uniquePricedProductsCount, 2);
    assert.equal(report.summary.pricingCoveragePercent, 66.67);
    assert.equal(report.summary.productsZeroCostCount, 1);
    assert.equal(report.summary.productsWithoutEanCount, 1);

    // Linhas calculadas:
    // Produto 1: 100 - 20 - (12 + 6) - 15 = 47 bruto; 47 - 2 = 45 líq -> 45%
    // Produto 2: 60 - 50 - (7.2 + 6 = 13.2) - 12 = -15.2 bruto; -15.2 - 5 = -20.2 líq -> -33.67%
    assert.equal(report.productRows.length, 2);
    assert.equal(report.summary.negativeProfitCount, 1);
    assert.equal(report.summary.healthyMarginCount, 1);
    assert.equal(report.summary.averageNetMarginPercent, 5.66);

    // Métricas por plataforma
    const mlMetric = report.platformMetrics.find((m) => m.platformId === 10)!;
    assert.equal(mlMetric.pricedCount, 2);
    assert.equal(mlMetric.unpricedCount, 1);
    assert.equal(mlMetric.negativeProfitCount, 1);

    const shopeeMetric = report.platformMetrics.find((m) => m.platformId === 20)!;
    assert.equal(shopeeMetric.pricedCount, 0);
    assert.equal(shopeeMetric.unpricedCount, 3);

    // Tabela criada: 100 - 20 - 18 - 10 - 5 (5%) - 4 = 43 bruto; 43 - 2 = 41 líq -> 41%
    assert.equal(report.pricingTableMetrics.length, 1);
    assert.equal(report.pricingTableMetrics[0].pricedItemCount, 1);
    assert.equal(report.pricingTableMetrics[0].averageNetProfit, 41);
    assert.equal(report.pricingTableMetrics[0].averageMarginPercent, 41);

    // Condições comerciais: 301 vence em 6d (vence_em_breve), 302 expirada
    assert.equal(report.summary.activeNegotiationsCount, 1);
    assert.equal(report.summary.expiringNegotiationsCount, 1);
    assert.equal(report.summary.expiredNegotiationsCount, 1);
    assert.equal(report.summary.totalUnitSavings, 10);
    assert.equal(report.summary.averageDiscountPercent, 33.33);
    assert.equal(report.negotiationMetrics[0].status, "vence_em_breve");
    assert.equal(report.negotiationMetrics[0].daysRemaining, 6);
    assert.equal(report.negotiationMetrics[1].status, "expirada");

    // Alertas gerados
    const alertIds = new Set(report.alerts.map((a) => a.id));
    assert.ok(alertIds.has("negative-profit"));
    assert.ok(alertIds.has("zero-cost"));
    assert.ok(alertIds.has("expiring-negotiations"));
    assert.ok(alertIds.has("expired-negotiations"));
    assert.ok(alertIds.has("unpriced-products"));
    assert.ok(alertIds.has("missing-ean"));
  });

  it("valida cópia de tabela de frete e calcula frete reutilizado de outra plataforma no buildManagerReport", () => {
    const validCopy = shippingTableCopySchema.parse({
      sourceTableId: "12",
      name: "Frete ML Reutilizado",
    });
    assert.equal(validCopy.sourceTableId, 12);
    assert.equal(validCopy.name, "Frete ML Reutilizado");
    assert.equal(validCopy.active, true);

    assert.throws(() =>
      shippingTableCopySchema.parse({
        sourceTableId: 0,
      })
    );

    const mlSeedTables = buildMercadoLivreSeedTables();
    const mlStandardSeed = mlSeedTables[0];
    const mlOptionalSeed = mlSeedTables[1];

    const products = [
      {
        id: 1,
        sku: "SKU-SHARED-FREIGHT",
        ean: "7890000000011",
        name: "Produto Leve",
        brand: null,
        category: null,
        supplier: null,
        weight: 0.25,
        width: null,
        length: null,
        height: null,
        costPrice: 15,
        competitorPrice: null,
        minMarginPercent: null,
        effectiveCostPrice: 15,
        costSource: "base" as const,
        isKit: false,
        kitItems: [],
        activeNegotiationPrice: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const mlShippingTables = [
      {
        id: 1001,
        platformId: 10,
        name: mlStandardSeed.name,
        slug: mlStandardSeed.slug,
        description: mlStandardSeed.description,
        reputationLevel: mlStandardSeed.reputationLevel,
        shippingType: mlStandardSeed.shippingType,
        capHalfPriceBelow: mlStandardSeed.capHalfPriceBelow,
        minCost: mlStandardSeed.minCost,
        freeShippingMandatoryFrom: mlStandardSeed.freeShippingMandatoryFrom,
        volumetricMode: "global" as const,
        volumetricDivisor: null,
        active: true,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        rules: mlStandardSeed.rules.map((r, idx) => ({
          id: idx + 1,
          tableId: 1001,
          ...r,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        })),
      },
      {
        id: 1002,
        platformId: 10,
        name: mlOptionalSeed.name,
        slug: mlOptionalSeed.slug,
        description: mlOptionalSeed.description,
        reputationLevel: mlOptionalSeed.reputationLevel,
        shippingType: mlOptionalSeed.shippingType,
        capHalfPriceBelow: mlOptionalSeed.capHalfPriceBelow,
        minCost: mlOptionalSeed.minCost,
        freeShippingMandatoryFrom: mlOptionalSeed.freeShippingMandatoryFrom,
        volumetricMode: "global" as const,
        volumetricDivisor: null,
        active: true,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        rules: mlOptionalSeed.rules.map((r, idx) => ({
          id: idx + 1000,
          tableId: 1002,
          ...r,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        })),
      },
    ];

    const platforms = [
      {
        id: 10,
        name: "Mercado Livre",
        slug: "mercado-livre",
        color: "#eab308",
        commissionRate: 12,
        fixedFee: 6,
        notes: null,
        active: true,
        shippingTableCount: 2,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        shippingTables: mlShippingTables,
      },
      {
        id: 20,
        name: "Shopee",
        slug: "shopee",
        color: "#f97316",
        commissionRate: 14,
        fixedFee: 4,
        notes: null,
        active: true,
        shippingTableCount: 0,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        shippingTables: [],
      },
    ];

    // Preço na Shopee (platformId: 20) reutilizando tabela 1001 do Mercado Livre
    // com frete grátis opcional (< R$ 79) => piso mínimo R$ 12,95
    const savedPrices = [
      {
        id: 500,
        productId: 1,
        platformId: 20,
        shippingTableId: 1001,
        salePrice: 50,
        customFreight: null,
        offerOptionalFreeShipping: true,
        updatedAt: "2026-12-08T00:00:00.000Z",
      },
    ];

    const report = buildManagerReport({
      products,
      platforms,
      savedPrices,
      pricingTables: [],
      negotiations: [],
    });

    assert.equal(report.productRows.length, 1);
    assert.equal(report.productRows[0].platformId, 20);
    assert.equal(report.productRows[0].freightValue, 12.95);
    // Taxa = 50 * 0.14 + 4 = 11.00; Custo = 15; Frete = 12.95
    // L. Bruto = 50 - 15 - 11 - 12.95 = 11.05; Imp 10% custo = 1.50; L. Líq = 9.55
    assert.equal(report.productRows[0].feeValue, 11);
    assert.equal(report.productRows[0].grossProfit, 11.05);
    assert.equal(report.productRows[0].netProfit, 9.55);
    assert.equal(report.productRows[0].profitMarginPercent, 19.1);
  });
});

describe("Operações em Lote no Banco (db-batch)", () => {
  it("divide arrays em chunks de tamanho exato para comandos em massa", () => {
    assert.deepEqual(chunkArray([], 250), []);
    assert.deepEqual(chunkArray([1, 2, 3, 4], 2), [
      [1, 2],
      [3, 4],
    ]);
    assert.deepEqual(chunkArray([1, 2, 3, 4, 5], 2), [
      [1, 2],
      [3, 4],
      [5],
    ]);
    assert.deepEqual(chunkArray(["a", "b"], 0), [["a"], ["b"]]);
  });
});

describe("Personalização da Empresa (Branding e Tema)", () => {
  it("valida schema de identidade visual e rejeita cores ou imagens inválidas", () => {
    const valid = companyBrandingSchema.parse({
      companyName: "Minha Loja SA",
      companySubtitle: "Operação Multicanal",
      headerTitle: "Portal de Precificação",
      logoDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
      primaryColor: "#2563EB",
      sidebarBgColor: "#0c192c",
      sidebarTextColor: "#f1f5f9",
      accentColor: "#0ea5e9",
      loginBgFrom: "#0c192c",
      loginBgTo: "#1e3a8a",
    });

    assert.equal(valid.companyName, "Minha Loja SA");
    assert.equal(valid.primaryColor, "#2563eb");

    assert.throws(() =>
      companyBrandingSchema.parse({
        companyName: "Empresa Teste",
        headerTitle: "Sistema",
        primaryColor: "azul",
        sidebarBgColor: "#0f172a",
        sidebarTextColor: "#f1f5f9",
        accentColor: "#10b981",
        loginBgFrom: "#0f172a",
        loginBgTo: "#1e1b4b",
      })
    );

    assert.throws(() =>
      companyBrandingSchema.parse({
        companyName: "Empresa Teste",
        headerTitle: "Sistema",
        logoDataUrl: "https://example.com/logo.png",
        primaryColor: "#4f46e5",
        sidebarBgColor: "#0f172a",
        sidebarTextColor: "#f1f5f9",
        accentColor: "#10b981",
        loginBgFrom: "#0f172a",
        loginBgTo: "#1e1b4b",
      })
    );
  });

  it("gera escala completa de cores e variáveis CSS dinâmicas", () => {
    const scale = buildPrimaryScale("#10b981");
    assert.equal(scale["600"], "#10b981");
    assert.match(scale["50"], /^#[0-9a-f]{6}$/);
    assert.match(scale["950"], /^#[0-9a-f]{6}$/);

    const css = buildBrandingCssVariables({
      ...DEFAULT_BRANDING,
      primaryColor: "#10b981",
      sidebarBgColor: "#071f18",
    });
    assert.ok(css.includes("--brand-primary: #10b981;"));
    assert.ok(css.includes("--color-indigo-600: #10b981;"));
    assert.ok(css.includes("--brand-sidebar-bg: #071f18;"));
  });

  it("valida logomarca opcional de plataforma e propaga no buildManagerReport", () => {
    const sampleLogo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    const parsedWithLogo = platformSchema.parse({
      name: "Shopee Oficial",
      color: "#ee4d2d",
      logoDataUrl: sampleLogo,
    });
    assert.equal(parsedWithLogo.logoDataUrl, sampleLogo);

    const parsedWithoutLogo = platformSchema.parse({
      name: "TikTok Shop",
      color: "#0f172a",
    });
    assert.equal(parsedWithoutLogo.logoDataUrl, null);

    assert.throws(() =>
      platformSchema.parse({
        name: "Canal Inválido",
        logoDataUrl: "https://cdn.example.com/logo.png",
      })
    );

    const report = buildManagerReport({
      products: [
        {
          id: 1,
          sku: "SKU-LOGO-1",
          ean: "7890000000011",
          name: "Item Teste",
          brand: null,
          category: null,
          supplier: null,
          weight: 0.3,
          width: null,
          length: null,
          height: null,
          costPrice: 20,
          competitorPrice: null,
          minMarginPercent: null,
          effectiveCostPrice: 20,
          costSource: "base",
          isKit: false,
          kitItems: [],
          activeNegotiationPrice: null,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      platforms: [
        {
          id: 10,
          name: "Shopee Oficial",
          slug: "shopee-oficial",
          color: "#ee4d2d",
          logoDataUrl: sampleLogo,
          commissionRate: 15,
          fixedFee: 4,
          notes: null,
          active: true,
          shippingTableCount: 0,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
          shippingTables: [],
        },
      ],
      savedPrices: [
        {
          id: 1,
          productId: 1,
          platformId: 10,
          shippingTableId: null,
          salePrice: 80,
          customFreight: 10,
          offerOptionalFreeShipping: false,
          updatedAt: "2026-12-08T00:00:00.000Z",
        },
      ],
      pricingTables: [
        {
          id: 77,
          name: "Tabela Shopee Logo",
          description: null,
          platformId: 10,
          platform: {
            id: 10,
            name: "Shopee Oficial",
            slug: "shopee-oficial",
            color: "#ee4d2d",
          },
          shippingTableId: null,
          shippingTableName: null,
          tableTypeId: null,
          tableTypeName: null,
          pricingTypeId: null,
          pricingTypeName: null,
          commissionRate: 15,
          fixedFee: 4,
          taxRateOnCost: 10,
          defaultFreight: 10,
          pricingMode: "margin",
          targetMargin: 20,
          enableOtherAdditions: false,
          otherAdditionsType: "fixed",
          defaultOtherAdditions: 0,
          enableOtherDiscounts: false,
          otherDiscountsType: "fixed",
          defaultOtherDiscounts: 0,
          createdByName: "Admin",
          itemCount: 1,
          items: [
            {
              id: 1,
              productId: 1,
              salePrice: 80,
              snapshotCostPrice: 20,
              customFreight: 10,
              offerOptionalFreeShipping: false,
              otherAdditions: null,
              otherDiscounts: null,
            },
          ],
          createdAt: "2026-12-08T00:00:00.000Z",
          updatedAt: "2026-12-08T00:00:00.000Z",
        },
      ],
      negotiations: [],
    });

    assert.equal(report.platformMetrics[0].platformLogoDataUrl, sampleLogo);
    assert.equal(report.productRows[0].platformLogoDataUrl, sampleLogo);
    assert.equal(report.pricingTableMetrics[0].platformLogoDataUrl, sampleLogo);
  });
});

describe("Consistência de Hidratação SSR (CSS Vars e Datas Determinísticas)", () => {
  it("gera mapa determinístico de variáveis CSS para o elemento raiz", () => {
    const vars = buildBrandingCssVarMap(DEFAULT_BRANDING);
    assert.equal(vars["--brand-primary"], "#4f46e5");
    assert.equal(vars["--color-indigo-600"], "#4f46e5");
    assert.ok(vars["--color-indigo-50"].startsWith("#"));
  });

  it("formata datas de forma determinística no fuso America/Sao_Paulo mesmo na virada UTC", () => {
    // 2026-12-10T01:30:00.000Z corresponde a 09/12/2026 22:30:00 em America/Sao_Paulo (UTC-3)
    const isoUtcAfterMidnight = "2026-12-10T01:30:00.000Z";
    assert.equal(formatDatePtBr(isoUtcAfterMidnight), "09/12/2026");
    assert.match(
      formatDateTimePtBr(isoUtcAfterMidnight),
      /^09\/12\/2026.*22:30:00$/
    );
    assert.equal(formatDatePtBr("invalid-date"), "");
  });
});

describe("Configuração de Cookie de Sessão em Produção (HTTP/HTTPS)", () => {
  it("respeita COOKIE_SECURE explícito e usa fallback baseado em NODE_ENV", () => {
    assert.equal(
      isSessionCookieSecure({ NODE_ENV: "production", COOKIE_SECURE: "false" }),
      false
    );
    assert.equal(
      isSessionCookieSecure({ NODE_ENV: "production", COOKIE_SECURE: "0" }),
      false
    );
    assert.equal(
      isSessionCookieSecure({ NODE_ENV: "development", COOKIE_SECURE: "true" }),
      true
    );
    assert.equal(
      isSessionCookieSecure({ NODE_ENV: "development", COOKIE_SECURE: "1" }),
      true
    );
    assert.equal(isSessionCookieSecure({ NODE_ENV: "production" }), true);
    assert.equal(isSessionCookieSecure({ NODE_ENV: "development" }), false);
  });
});

describe("Segurança, Auditoria, Manutenção e Notificações (Blocos 1 e 4)", () => {
  it("bloqueia tentativas de login após atingir maxAttempts e reseta ao expirar janela", () => {
    const t0 = new Date("2026-12-10T10:00:00.000Z");
    const step4 = evaluateRateLimitState({
      attempts: 3,
      windowStart: t0,
      blockedUntil: null,
      now: new Date("2026-12-10T10:02:00.000Z"),
      maxAttempts: 5,
      windowMs: 15 * 60 * 1000,
      blockMs: 15 * 60 * 1000,
    });
    assert.equal(step4.allowed, true);
    assert.equal(step4.nextAttempts, 4);
    assert.equal(step4.nextBlockedUntil, null);

    const step5 = evaluateRateLimitState({
      attempts: step4.nextAttempts,
      windowStart: step4.nextWindowStart,
      blockedUntil: step4.nextBlockedUntil,
      now: new Date("2026-12-10T10:03:00.000Z"),
      maxAttempts: 5,
      windowMs: 15 * 60 * 1000,
      blockMs: 15 * 60 * 1000,
    });
    assert.equal(step5.allowed, false);
    assert.ok(step5.nextBlockedUntil !== null);
    assert.equal(step5.retryAfterSeconds, 900);

    const afterExpiry = evaluateRateLimitState({
      attempts: step5.nextAttempts,
      windowStart: step5.nextWindowStart,
      blockedUntil: step5.nextBlockedUntil,
      now: new Date("2026-12-10T10:20:00.000Z"),
      maxAttempts: 5,
      windowMs: 15 * 60 * 1000,
      blockMs: 15 * 60 * 1000,
    });
    assert.equal(afterExpiry.allowed, true);
    assert.equal(afterExpiry.nextAttempts, 1);
    assert.equal(afterExpiry.nextBlockedUntil, null);
  });

  it("valida changePasswordSchema rejeitando confirmação divergente ou senha igual à atual", () => {
    const valid = changePasswordSchema.safeParse({
      currentPassword: "Admin@123",
      newPassword: "NovaSenha@2026",
      confirmPassword: "NovaSenha@2026",
      revokeOtherSessions: true,
    });
    assert.equal(valid.success, true);

    const mismatch = changePasswordSchema.safeParse({
      currentPassword: "Admin@123",
      newPassword: "NovaSenha@2026",
      confirmPassword: "OutraSenha@2026",
    });
    assert.equal(mismatch.success, false);

    const sameAsCurrent = changePasswordSchema.safeParse({
      currentPassword: "Admin@123",
      newPassword: "Admin@123",
      confirmPassword: "Admin@123",
    });
    assert.equal(sameAsCurrent.success, false);
  });

  it("sanitiza detalhes da auditoria removendo senhas/tokens e omitindo imagens base64", () => {
    const cleaned = sanitizeAuditDetails({
      companyName: "Minha Loja",
      password: "secret",
      passwordHash: "hash123",
      token: "tok",
      logoDataUrl: "data:image/png;base64," + "A".repeat(400),
      nested: { currentPassword: "123", active: true },
    }) as Record<string, unknown>;

    assert.equal(cleaned.companyName, "Minha Loja");
    assert.equal("password" in cleaned, false);
    assert.equal("passwordHash" in cleaned, false);
    assert.equal("token" in cleaned, false);
    assert.equal(cleaned.logoDataUrl, "[imagem omitida]");
    assert.deepEqual(cleaned.nested, { active: true });
  });

  it("valida cabeçalho Authorization Bearer do cron de manutenção", () => {
    assert.equal(
      isValidCronAuthorization("Bearer segredo-super-forte", "segredo-super-forte"),
      true
    );
    assert.equal(
      isValidCronAuthorization("Bearer errado", "segredo-super-forte"),
      false
    );
    assert.equal(
      isValidCronAuthorization(null, "segredo-super-forte"),
      false
    );
    assert.equal(
      isValidCronAuthorization("Bearer qualquer", undefined),
      false
    );
  });

  it("monta notificações do cabeçalho ordenadas por severidade", () => {
    const items = buildHeaderNotifications({
      usesDefaultPassword: true,
      expiredNegotiationsCount: 2,
      expiringSoonNegotiationsCount: 3,
      productsWithoutCostCount: 4,
      lossPricesCount: 1,
    });

    assert.equal(items.length, 5);
    assert.equal(items[0].id, "default-password");
    assert.equal(items[0].severity, "critical");
    assert.equal(items[1].id, "loss-prices");
    assert.equal(items[1].severity, "critical");
    assert.equal(items[2].id, "expired-negotiations");
    assert.equal(items[3].id, "expiring-negotiations");
    assert.equal(items[4].id, "products-without-cost");
    assert.equal(items[4].severity, "info");
  });
});

describe("Taxonomia, Concorrência, Matriz Comparativa e Recálculo de Tabelas (Blocos 2 e 3)", () => {
  it("valida productSchema com marca, categoria, fornecedor, preço concorrente e margem mínima", () => {
    const parsed = productSchema.parse({
      sku: "SKU-TAX-1",
      name: "Mouse Gamer RGB",
      brand: " Logitech ",
      category: " Periféricos ",
      supplier: " Distribuidora Sul ",
      costPrice: 80,
      competitorPrice: 159.9,
      minMarginPercent: 18,
      weight: 0.35,
    });

    assert.equal(parsed.brand, "Logitech");
    assert.equal(parsed.category, "Periféricos");
    assert.equal(parsed.supplier, "Distribuidora Sul");
    assert.equal(parsed.competitorPrice, 159.9);
    assert.equal(parsed.minMarginPercent, 18);
  });

  it("faz round-trip de buildProductTemplateXlsx + parseProductSpreadsheet com taxonomia e concorrência", async () => {
    const buffer = await buildProductTemplateXlsx([
      {
        sku: "SKU-XLSX-TAX",
        ean: "7891000000094",
        name: "Teclado Mecânico",
        brand: "Redragon",
        category: "Teclados",
        supplier: "Importadora SP",
        costPrice: 120,
        competitorPrice: 249.9,
        minMarginPercent: 15,
        weight: 0.85,
      },
    ]);

    const parsed = await parseProductSpreadsheet(buffer, "modelo.xlsx");
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].parseError, null);
    assert.equal(parsed[0].brand, "Redragon");
    assert.equal(parsed[0].category, "Teclados");
    assert.equal(parsed[0].supplier, "Importadora SP");
    assert.equal(parsed[0].competitorPrice, 249.9);
    assert.equal(parsed[0].minMarginPercent, 15);
  });

  it("detecta tabela desatualizada quando custo muda e recalcula preço em 1 clique mantendo margem alvo", () => {
    const productsMap = new Map([
      [
        1,
        {
          id: 1,
          sku: "SKU-RECALC",
          ean: null,
          name: "Fone Bluetooth",
          brand: "JBL",
          category: "Áudio",
          supplier: null,
          weight: 0.3,
          width: null,
          length: null,
          height: null,
          costPrice: 50,
          competitorPrice: 140,
          minMarginPercent: 15,
          effectiveCostPrice: 50, // subiu de 30 para 50
          costSource: "base" as const,
          isKit: false,
          kitItems: [],
          activeNegotiationPrice: null,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
      ],
    ]);

    const table = {
      id: 10,
      name: "Tabela Padrão Shopee",
      description: null,
      platformId: 1,
      platform: { id: 1, name: "Shopee", slug: "shopee", color: "#ee4d2d" },
      shippingTableId: null,
      shippingTableName: null,
      tableTypeId: null,
      tableTypeName: null,
      pricingTypeId: null,
      pricingTypeName: null,
      commissionRate: 15,
      fixedFee: 4,
      taxRateOnCost: 10,
      defaultFreight: 10,
      pricingMode: "margin" as const,
      targetMargin: 20,
      enableOtherAdditions: false,
      otherAdditionsType: "fixed" as const,
      defaultOtherAdditions: 0,
      enableOtherDiscounts: false,
      otherDiscountsType: "fixed" as const,
      defaultOtherDiscounts: 0,
      createdByName: "Admin",
      itemCount: 1,
      items: [
        {
          id: 1,
          productId: 1,
          salePrice: 72,
          snapshotCostPrice: 30, // salvo quando custo era R$ 30
          customFreight: 10,
          offerOptionalFreeShipping: false,
          otherAdditions: null,
          otherDiscounts: null,
        },
      ],
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-05T00:00:00.000Z",
    };

    const staleness = evaluatePricingTableStaleness(table, productsMap);
    assert.equal(staleness.isStale, true);
    assert.equal(staleness.affectedItemCount, 1);
    assert.equal(staleness.costIncreasedCount, 1);
    assert.equal(staleness.negativeMarginCount, 1);
    assert.equal(staleness.maxCostDelta, 20);
    assert.deepEqual(staleness.affectedSkus, ["SKU-RECALC"]);

    const recalculated = recalculatePricingTableItems({
      table,
      productsById: productsMap,
    });
    assert.equal(recalculated.length, 1);
    assert.equal(recalculated[0].snapshotCostPrice, 50);
    assert.equal(recalculated[0].priceChanged, true);

    const checkCalc = calculatePricingRow({
      costPrice: 50,
      salePrice: recalculated[0].salePrice,
      commissionRate: 15,
      fixedFee: 4,
      freight: 10,
      taxRateOnCost: 10,
    });
    assert.ok(Math.abs(checkCalc.profitMarginPercent - 20) <= 0.1);
  });

  it("monta matriz comparativa SKU x Plataformas com destaque de melhor canal, concorrente e margem mínima", () => {
    const matrix = buildSkuPlatformMatrix({
      products: [
        {
          id: 1,
          sku: "SKU-MAT",
          ean: "7891111111111",
          name: "Webcam Full HD",
          brand: "Logitech",
          category: "Vídeo",
          supplier: "Distribuidora A",
          weight: 0.4,
          width: null,
          length: null,
          height: null,
          costPrice: 50,
          competitorPrice: 110,
          minMarginPercent: 18,
          effectiveCostPrice: 50,
          costSource: "base",
          isKit: false,
          kitItems: [],
          activeNegotiationPrice: null,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      platforms: [
        {
          id: 1,
          name: "Shopee",
          slug: "shopee",
          color: "#ee4d2d",
          logoDataUrl: null,
          commissionRate: 20,
          fixedFee: 4,
          notes: null,
          active: true,
          shippingTableCount: 0,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
          shippingTables: [],
        },
        {
          id: 2,
          name: "TikTok Shop",
          slug: "tiktok-shop",
          color: "#0f172a",
          logoDataUrl: null,
          commissionRate: 6,
          fixedFee: 2,
          notes: null,
          active: true,
          shippingTableCount: 0,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
          shippingTables: [],
        },
      ],
      savedPrices: [
        {
          id: 1,
          productId: 1,
          platformId: 1,
          shippingTableId: null,
          salePrice: 120, // acima do concorrente (110)
          customFreight: 10,
          offerOptionalFreeShipping: false,
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
        {
          id: 2,
          productId: 1,
          platformId: 2,
          shippingTableId: null,
          salePrice: 105, // abaixo do concorrente e margem alta no TikTok
          customFreight: 10,
          offerOptionalFreeShipping: false,
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
      ],
    });

    assert.equal(matrix.rows.length, 1);
    const row = matrix.rows[0];
    assert.equal(row.bestPlatformId, 2); // TikTok com comissão menor dá margem melhor
    assert.equal(row.cellsByPlatformId[1].aboveCompetitor, true);
    assert.equal(row.cellsByPlatformId[2].aboveCompetitor, false);
    assert.equal(matrix.summary.aboveCompetitorCellsCount, 1);
    assert.equal(matrix.summary.fullyPricedProductsCount, 1);
  });

  it("inclui alerta de tabelas salvas desatualizadas nas notificações do cabeçalho", () => {
    const items = buildHeaderNotifications({
      usesDefaultPassword: false,
      expiredNegotiationsCount: 0,
      expiringSoonNegotiationsCount: 0,
      productsWithoutCostCount: 0,
      lossPricesCount: 0,
      stalePricingTablesCount: 3,
    });

    assert.equal(items.length, 1);
    assert.equal(items[0].id, "stale-pricing-tables");
    assert.equal(items[0].href, "/precificacao/tabelas?status=stale");
    assert.equal(items[0].count, 3);
  });
});

describe("Parâmetros do Sistema, Markup, Arredondamento e Controle de Peso Cubado", () => {
  it("calcula markupPercent e markupFactor corretamente em calculatePricingRow", () => {
    const calc = calculatePricingRow({
      costPrice: 50,
      salePrice: 120,
      commissionRate: 15,
      fixedFee: 5,
      freight: 12,
      taxRateOnCost: 10,
    });

    // Taxa = 120*0.15 + 5 = 23; Bruto = 120 - 50 - 23 - 12 = 35; Imposto = 5; Líq = 30
    assert.equal(calc.netProfit, 30);
    assert.equal(calc.profitMarginPercent, 25);
    assert.equal(calc.markupPercent, 60); // 30 / 50 = 60%
    assert.equal(calc.markupFactor, 2.4); // 120 / 50 = 2.4x
  });

  it("sugere preço por Markup Líquido (>100% inclusive) com convergência de frete e por Multiplicador", () => {
    const [mlStandard] = buildMercadoLivreSeedTables();
    const mlRulesWithIds = mlStandard.rules.map((r, idx) => ({
      id: idx + 1,
      ...r,
    }));

    // Markup líquido de 120% sobre custo de R$ 40 (imposto 10%, comissão 12%, taxa fixa 6, frete tabela ML)
    const suggestedNet = suggestSalePrice({
      pricingMode: "markup_net",
      costPrice: 40,
      targetValue: 120,
      commissionRate: 12,
      fixedFee: 6,
      taxRateOnCost: 10,
      shippingTable: {
        meta: mlStandard,
        rules: mlRulesWithIds,
        weightKg: 0.4,
        widthCm: 15,
        lengthCm: 15,
        heightCm: 8,
      },
    });
    assert.ok(suggestedNet !== null && suggestedNet > 79);

    const resolvedLookup = findShippingCost(mlStandard, mlRulesWithIds, {
      price: suggestedNet!,
      weightKg: 0.4,
      widthCm: 15,
      lengthCm: 15,
      heightCm: 8,
    });
    const check = calculatePricingRow({
      costPrice: 40,
      salePrice: suggestedNet!,
      commissionRate: 12,
      fixedFee: 6,
      freight: resolvedLookup.finalCost ?? 0,
      taxRateOnCost: 10,
    });
    assert.ok(Math.abs(check.markupPercent - 120) <= 0.15);

    // Markup multiplicador 2.35x com arredondamento para ,90
    const suggestedFactor = suggestSalePrice({
      pricingMode: "markup_factor",
      costPrice: 40,
      targetValue: 2.35,
      commissionRate: 12,
      fixedFee: 6,
      roundingMode: "end_90",
    });
    // 40 * 2.35 = 94.00 -> termina em ,90 => 94.90
    assert.equal(suggestedFactor, 94.9);
  });

  it("aplica os 6 modos de arredondamento de preço sugerido", () => {
    assert.equal(applyPriceRounding(84.37, "none"), 84.37);
    assert.equal(applyPriceRounding(84.37, "end_90"), 84.9);
    assert.equal(applyPriceRounding(84.95, "end_90"), 85.9);
    assert.equal(applyPriceRounding(84.37, "end_99"), 84.99);
    assert.equal(applyPriceRounding(84.37, "step_010"), 84.4);
    assert.equal(applyPriceRounding(84.37, "step_050"), 84.5);
    assert.equal(applyPriceRounding(84.37, "ceil_int"), 85);
  });

  it("respeita parâmetro global e exceção por tabela para peso cubado no cálculo de frete", () => {
    // Produto leve (0.3 kg real), caixa grande (40x30x25 = 30.000 cm3 -> 5 kg no divisor 6000)
    const metaBase = { capHalfPriceBelow: null };
    const rules = [
      { id: 1, weightMinKg: 0, weightMaxKg: 1, priceMin: 0, priceMax: null, cost: 15 },
      { id: 2, weightMinKg: 4, weightMaxKg: 5, priceMin: 0, priceMax: null, cost: 35 },
      { id: 3, weightMinKg: 5, weightMaxKg: 8, priceMin: 0, priceMax: null, cost: 42 },
    ];

    // 1. Global ativo (divisor 6000): cubado = 5 kg -> R$ 35
    const globalEnabled = findShippingCost(metaBase, rules, {
      price: 100,
      weightKg: 0.3,
      widthCm: 40,
      lengthCm: 30,
      heightCm: 25,
      useVolumetricWeight: true,
      volumetricDivisor: 6000,
    });
    assert.equal(globalEnabled.finalCost, 35);
    assert.equal(globalEnabled.consideredWeightKg, 5);
    assert.equal(globalEnabled.usedVolumetricWeight, true);

    // 2. Global desativado: usa somente peso real 0.3 kg -> R$ 15
    const globalDisabled = findShippingCost(metaBase, rules, {
      price: 100,
      weightKg: 0.3,
      widthCm: 40,
      lengthCm: 30,
      heightCm: 25,
      useVolumetricWeight: false,
      volumetricDivisor: 6000,
    });
    assert.equal(globalDisabled.finalCost, 15);
    assert.equal(globalDisabled.consideredWeightKg, 0.3);
    assert.equal(globalDisabled.volumetricEnabled, false);
    assert.equal(globalDisabled.usedVolumetricWeight, false);

    // 3. Divisor global customizado 5000 (30000 / 5000 = 6 kg): cai na faixa 5..8 -> R$ 42
    const customDivisor = findShippingCost(metaBase, rules, {
      price: 100,
      weightKg: 0.3,
      widthCm: 40,
      lengthCm: 30,
      heightCm: 25,
      useVolumetricWeight: true,
      volumetricDivisor: 5000,
    });
    assert.equal(customDivisor.volumetricWeightKg, 6);
    assert.equal(customDivisor.finalCost, 42);

    // 4. Exceção na tabela: "enabled" vence global false; "disabled" vence global true
    const tableForcesEnabled = findShippingCost(
      { ...metaBase, volumetricMode: "enabled", volumetricDivisor: null },
      rules,
      {
        price: 100,
        weightKg: 0.3,
        widthCm: 40,
        lengthCm: 30,
        heightCm: 25,
        useVolumetricWeight: false,
        volumetricDivisor: 6000,
      }
    );
    assert.equal(tableForcesEnabled.finalCost, 35);
    assert.equal(tableForcesEnabled.volumetricEnabled, true);

    const tableForcesDisabled = findShippingCost(
      { ...metaBase, volumetricMode: "disabled", volumetricDivisor: null },
      rules,
      {
        price: 100,
        weightKg: 0.3,
        widthCm: 40,
        lengthCm: 30,
        heightCm: 25,
        useVolumetricWeight: true,
        volumetricDivisor: 6000,
      }
    );
    assert.equal(tableForcesDisabled.finalCost, 15);
    assert.equal(tableForcesDisabled.volumetricEnabled, false);
  });

  it("recalcula tabela salva em modo markup_net e markup_factor aplicando arredondamento", () => {
    const productsMap = new Map([
      [
        1,
        {
          id: 1,
          sku: "SKU-MKP",
          ean: null,
          name: "Produto Markup",
          brand: null,
          category: null,
          supplier: null,
          weight: 0.4,
          width: null,
          length: null,
          height: null,
          costPrice: 50,
          competitorPrice: null,
          minMarginPercent: null,
          effectiveCostPrice: 50,
          costSource: "base" as const,
          isKit: false,
          kitItems: [],
          activeNegotiationPrice: null,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-12T00:00:00.000Z",
        },
      ],
    ]);

    const baseTable = {
      id: 99,
      name: "Tabela Markup",
      description: null,
      platformId: 1,
      platform: { id: 1, name: "Shopee", slug: "shopee", color: "#ee4d2d" },
      shippingTableId: null,
      shippingTableName: null,
      tableTypeId: null,
      tableTypeName: null,
      pricingTypeId: null,
      pricingTypeName: null,
      commissionRate: 15,
      fixedFee: 5,
      taxRateOnCost: 10,
      defaultFreight: 12,
      pricingMode: "markup_net" as const,
      targetMargin: 120,
      enableOtherAdditions: false,
      otherAdditionsType: "fixed" as const,
      defaultOtherAdditions: 0,
      enableOtherDiscounts: false,
      otherDiscountsType: "fixed" as const,
      defaultOtherDiscounts: 0,
      createdByName: "Admin",
      itemCount: 1,
      items: [
        {
          id: 1,
          productId: 1,
          salePrice: 90,
          snapshotCostPrice: 30,
          customFreight: 12,
          offerOptionalFreeShipping: false,
          otherAdditions: null,
          otherDiscounts: null,
        },
      ],
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-05T00:00:00.000Z",
    };

    const recalcNet = recalculatePricingTableItems({
      table: baseTable,
      productsById: productsMap,
    });
    const checkNet = calculatePricingRow({
      costPrice: 50,
      salePrice: recalcNet[0].salePrice,
      commissionRate: 15,
      fixedFee: 5,
      freight: 12,
      taxRateOnCost: 10,
    });
    assert.ok(Math.abs(checkNet.markupPercent - 120) <= 0.1);

    const recalcFactor = recalculatePricingTableItems({
      table: { ...baseTable, pricingMode: "markup_factor", targetMargin: 2.5 },
      productsById: productsMap,
      roundingMode: "end_99",
    });
    // 50 * 2.5 = 125.00 -> termina em ,99 => 125.99
    assert.equal(recalcFactor[0].salePrice, 125.99);
  });

  it("valida systemParametersSchema e limites de pricingTableSaveSchema por modo", () => {
    const validParams = systemParametersSchema.safeParse({
      useVolumetricWeight: false,
      volumetricDivisor: 5000,
      defaultPricingMode: "markup_net",
      defaultTaxRateOnCost: 12,
      defaultTargetMargin: 20,
      defaultTargetMarkup: 150,
      defaultTargetMarkupFactor: 2.5,
      priceRoundingMode: "end_90",
      lowMarginThreshold: 15,
      negotiationExpiryWarningDays: 10,
      defaultPageSize: 50,
    });
    assert.equal(validParams.success, true);

    const marginOver100 = pricingTableSaveSchema.safeParse({
      name: "Teste Margem Inválida",
      platformId: 1,
      commissionRate: 10,
      fixedFee: 2,
      taxRateOnCost: 10,
      defaultFreight: 10,
      pricingMode: "margin",
      targetMargin: 120,
      items: [],
    });
    assert.equal(marginOver100.success, false);

    const markupOver100 = pricingTableSaveSchema.safeParse({
      name: "Teste Markup Válido",
      platformId: 1,
      commissionRate: 10,
      fixedFee: 2,
      taxRateOnCost: 10,
      defaultFreight: 10,
      pricingMode: "markup_net",
      targetMargin: 120,
      items: [],
    });
    assert.equal(markupOver100.success, true);
  });
});

describe("Seletor de Colunas Visíveis (Produtos e Calculadora)", () => {
  const columns = [
    { id: "sku", label: "SKU", defaultVisible: true },
    { id: "name", label: "Nome", defaultVisible: true },
    { id: "brand", label: "Marca", defaultVisible: false },
    { id: "cost", label: "Custo", defaultVisible: true },
  ] as const;

  it("retorna colunas padrão ignorando ocultas por default", () => {
    assert.deepEqual(getDefaultVisibleColumnIds(columns), [
      "sku",
      "name",
      "cost",
    ]);
  });

  it("faz parse seguro de localStorage preservando ordem canônica e fallback para JSON inválido/vazio", () => {
    assert.deepEqual(parseStoredColumnIds(columns, null), [
      "sku",
      "name",
      "cost",
    ]);
    assert.deepEqual(parseStoredColumnIds(columns, "{corrompido"), [
      "sku",
      "name",
      "cost",
    ]);
    assert.deepEqual(parseStoredColumnIds(columns, "[]"), [
      "sku",
      "name",
      "cost",
    ]);
    assert.deepEqual(
      parseStoredColumnIds(
        columns,
        JSON.stringify(["brand", "inexistente", "sku", "brand"])
      ),
      ["sku", "brand"]
    );
  });

  it("alterna colunas preservando ordem e impede ocultar a última coluna restante", () => {
    const added = toggleColumnId(columns, ["sku", "name"], "brand");
    assert.deepEqual(added, ["sku", "name", "brand"]);

    const removed = toggleColumnId(columns, added, "name");
    assert.deepEqual(removed, ["sku", "brand"]);

    const blockedLast = toggleColumnId(columns, ["sku"], "sku");
    assert.deepEqual(blockedLast, ["sku"]);
  });
});

describe("Popup de Novidades do Lançamento", () => {
  it("contém itens válidos sem IDs duplicados e permissões catalogadas", () => {
    assert.equal(LATEST_RELEASE_ID, "2026-12-31");
    assert.ok(LATEST_RELEASE_ITEMS.length >= 8);
    assert.ok(RELEASE_HISTORY.length >= 2);
    assert.equal(RELEASE_HISTORY[0].id, LATEST_RELEASE_ID);

    const mobileCount = LATEST_RELEASE_ITEMS.find(
      (item) => item.id === "mobile-stock-count"
    );
    assert.ok(mobileCount, "Item mobile-stock-count deve existir na versão atual");
    assert.equal(mobileCount.isBeta, true);

    const previousRelease = RELEASE_HISTORY.find(
      (release) => release.id === "2026-12-17"
    );
    if (!previousRelease) {
      assert.fail("Histórico deve conter a versão de 17/12/2026");
    }

    const previousBetaIds = [
      "mercadolivre-integration",
      "inventory-management",
      "inventory-spreadsheet-import",
    ];
    for (const betaId of previousBetaIds) {
      const found: WhatsNewItem | undefined = previousRelease.items.find(
        (item) => item.id === betaId
      );
      assert.ok(found, `Item ${betaId} deve existir na versão 2026-12-17`);
      assert.equal(found.isBeta, true);
    }

    for (const release of RELEASE_HISTORY) {
      assert.ok(release.dateLabel.trim().length > 0);
      assert.ok(release.headline.trim().length > 0);
      const ids = new Set(release.items.map((item) => item.id));
      assert.equal(ids.size, release.items.length);

      for (const item of release.items) {
        assert.ok(item.title.trim().length > 0);
        assert.ok(item.description.trim().length > 0);
        if (item.requiredPermission) {
          assert.ok(ALL_PERMISSION_CODES.includes(item.requiredPermission));
        }
      }
    }
  });

  it("gera chave por usuário/versão e abre automaticamente enquanto não dispensado", () => {
    const key = getWhatsNewStorageKey("user-123");
    assert.equal(key, `precificahub:whats-new:${LATEST_RELEASE_ID}:user-123`);
    assert.equal(shouldAutoOpenWhatsNew(null), true);
    assert.equal(shouldAutoOpenWhatsNew("anything"), true);
    assert.equal(shouldAutoOpenWhatsNew("dismissed"), false);
  });
});

describe("Taxas Variáveis por Faixa de Preço (Shopee 2026 & TikTok Shop)", () => {
  const shopeeCnpjPreset = getFeePresetById("shopee-2026-cnpj")!;
  const shopeeCpfPreset = getFeePresetById("shopee-2026-cpf-alto-volume")!;
  const tiktokPadraoPreset = getFeePresetById("tiktok-shop-2026-padrao")!;
  const tiktokFretePreset = getFeePresetById("tiktok-shop-2026-programa-frete")!;

  const shopeeCnpjTable = toFeeTableCalculationInput(shopeeCnpjPreset);
  const shopeeCpfTable = toFeeTableCalculationInput(shopeeCpfPreset);
  const tiktokPadraoTable = toFeeTableCalculationInput(tiktokPadraoPreset);
  const tiktokFreteTable = toFeeTableCalculationInput(tiktokFretePreset);

  it("aplica todas as faixas da Shopee 2026 CNPJ e regra de 50% abaixo de R$ 9,00", () => {
    const under9 = resolveFeeForPrice(shopeeCnpjTable, 6);
    assert.equal(under9.matched, true);
    assert.equal(under9.fixedFeeCappedByHalfPrice, true);
    assert.equal(under9.commissionValue, 1.2);
    assert.equal(under9.fixedFeeValue, 3);
    assert.equal(under9.totalFeeValue, 4.2);

    const tier50 = resolveFeeForPrice(shopeeCnpjTable, 50);
    assert.equal(tier50.fixedFeeCappedByHalfPrice, false);
    assert.equal(tier50.commissionValue, 10);
    assert.equal(tier50.fixedFeeValue, 4.5);
    assert.equal(tier50.totalFeeValue, 14.5);

    const tier79 = resolveFeeForPrice(shopeeCnpjTable, 79.99);
    assert.equal(tier79.commissionRate, 20);
    assert.equal(tier79.fixedFeeValue, 4.5);
    assert.equal(tier79.totalFeeValue, 20.5);

    const tier80 = resolveFeeForPrice(shopeeCnpjTable, 80);
    assert.equal(tier80.commissionRate, 14);
    assert.equal(tier80.fixedFeeValue, 16);
    assert.equal(tier80.totalFeeValue, 27.2);

    const tier150 = resolveFeeForPrice(shopeeCnpjTable, 150);
    assert.equal(tier150.commissionRate, 14);
    assert.equal(tier150.fixedFeeValue, 20);
    assert.equal(tier150.totalFeeValue, 41);

    const tier250 = resolveFeeForPrice(shopeeCnpjTable, 250);
    assert.equal(tier250.commissionRate, 14);
    assert.equal(tier250.fixedFeeValue, 26);
    assert.equal(tier250.totalFeeValue, 61);
  });

  it("aplica o acréscimo de R$ 3,00 da Shopee 2026 CPF > 450 pedidos", () => {
    const at50 = resolveFeeForPrice(shopeeCpfTable, 50);
    assert.equal(at50.commissionValue, 10);
    assert.equal(at50.fixedFeeValue, 7.5);
    assert.equal(at50.totalFeeValue, 17.5);

    const at150 = resolveFeeForPrice(shopeeCpfTable, 150);
    assert.equal(at150.commissionValue, 21);
    assert.equal(at150.fixedFeeValue, 23);
    assert.equal(at150.totalFeeValue, 44);
  });

  it("aplica faixas do TikTok Shop Padrão e Programa de Frete (6% com teto R$ 50,00)", () => {
    const padrao30 = resolveFeeForPrice(tiktokPadraoTable, 30);
    assert.equal(padrao30.commissionValue, 3);
    assert.equal(padrao30.fixedFeeValue, 4);
    assert.equal(padrao30.totalFeeValue, 7);

    const padrao100 = resolveFeeForPrice(tiktokPadraoTable, 100);
    assert.equal(padrao100.commissionValue, 6);
    assert.equal(padrao100.fixedFeeValue, 6);
    assert.equal(padrao100.totalFeeValue, 12);

    const frete100 = resolveFeeForPrice(tiktokFreteTable, 100);
    assert.equal(frete100.extraFeeCapped, false);
    assert.equal(frete100.extraFeeValue, 6);
    assert.equal(frete100.totalFeeValue, 18);

    const frete1000 = resolveFeeForPrice(tiktokFreteTable, 1000);
    assert.equal(frete1000.extraFeeCapped, true);
    assert.equal(frete1000.extraFeeValue, 50);
    assert.equal(frete1000.totalFeeValue, 116);
  });

  it("converge suggestSalePrice corretamente entre degraus de taxa em Margem e Markup Líquido", () => {
    // Shopee Custo 40 + 10% imposto (44), Margem alvo 20% -> cai na faixa 80..99,99 (14% + 16)
    const shopeeTier80 = suggestSalePrice({
      pricingMode: "margin",
      costPrice: 40,
      targetValue: 20,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: shopeeCnpjTable,
      taxRateOnCost: 10,
      fallbackFreight: 0,
    });
    assert.ok(shopeeTier80 !== null);
    assert.ok(shopeeTier80 >= 80 && shopeeTier80 < 100);
    const check80 = calculatePricingRow({
      costPrice: 40,
      salePrice: shopeeTier80,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: shopeeCnpjTable,
      freight: 0,
      taxRateOnCost: 10,
    });
    assert.ok(check80.profitMarginPercent >= 19.95 && check80.profitMarginPercent < 20.5);

    // Shopee Custo 50 + 10% imposto (55), Margem alvo 15% -> cai na faixa 100..199,99 (14% + 20)
    const shopeeTier100 = suggestSalePrice({
      pricingMode: "margin",
      costPrice: 50,
      targetValue: 15,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: shopeeCnpjTable,
      taxRateOnCost: 10,
      fallbackFreight: 0,
    });
    assert.ok(shopeeTier100 !== null);
    assert.ok(shopeeTier100 >= 100 && shopeeTier100 < 200);
    const check100 = calculatePricingRow({
      costPrice: 50,
      salePrice: shopeeTier100,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: shopeeCnpjTable,
      freight: 0,
      taxRateOnCost: 10,
    });
    assert.ok(check100.profitMarginPercent >= 14.95 && check100.profitMarginPercent < 15.5);

    // TikTok + Programa Frete teto R$ 50: Custo 600 + 10% (660), Margem 20%
    // Com teto R$ 50: (660 + 6 + 50) / (1 - 0.06 - 0.20) = 716 / 0.74 = 967.57
    const tiktokCapped = suggestSalePrice({
      pricingMode: "margin",
      costPrice: 600,
      targetValue: 20,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: tiktokFreteTable,
      taxRateOnCost: 10,
      fallbackFreight: 0,
    });
    assert.equal(tiktokCapped, 967.57);
    const checkTiktok = calculatePricingRow({
      costPrice: 600,
      salePrice: tiktokCapped!,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: tiktokFreteTable,
      freight: 0,
      taxRateOnCost: 10,
    });
    assert.ok(checkTiktok.profitMarginPercent >= 19.95 && checkTiktok.profitMarginPercent < 20.1);

    // Markup Líquido 30% no TikTok Padrão
    const tiktokMarkup = suggestSalePrice({
      pricingMode: "markup_net",
      costPrice: 40,
      targetValue: 30,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: tiktokPadraoTable,
      taxRateOnCost: 10,
      fallbackFreight: 0,
    });
    assert.ok(tiktokMarkup !== null);
    const checkMarkup = calculatePricingRow({
      costPrice: 40,
      salePrice: tiktokMarkup,
      commissionRate: 0,
      fixedFee: 0,
      feeTable: tiktokPadraoTable,
      freight: 0,
      taxRateOnCost: 10,
    });
    assert.ok(checkMarkup.markupPercent >= 29.95);
  });

  it("propaga tabela de taxas variáveis em recalculatePricingTableItems, Matriz Comparativa e Relatórios", () => {
    const feeTableDto = {
      id: 501,
      platformId: 30,
      name: shopeeCnpjPreset.name,
      slug: shopeeCnpjPreset.slug,
      description: shopeeCnpjPreset.description,
      sellerType: shopeeCnpjPreset.sellerType,
      extraPercentRate: shopeeCnpjPreset.extraPercentRate,
      extraPercentMaxCap: shopeeCnpjPreset.extraPercentMaxCap,
      fixedFeeHalfPriceBelow: shopeeCnpjPreset.fixedFeeHalfPriceBelow,
      active: true,
      createdAt: "2026-12-14T00:00:00.000Z",
      updatedAt: "2026-12-14T00:00:00.000Z",
      rules: shopeeCnpjPreset.rules.map((r, idx) => ({
        id: idx + 1,
        tableId: 501,
        priceMin: r.priceMin,
        priceMax: r.priceMax,
        commissionRate: r.commissionRate,
        fixedFee: r.fixedFee,
        createdAt: "2026-12-14T00:00:00.000Z",
        updatedAt: "2026-12-14T00:00:00.000Z",
      })),
    };

    const platform = {
      id: 30,
      name: "Shopee",
      slug: "shopee",
      color: "#ee4d2d",
      logoDataUrl: null,
      commissionRate: 20,
      fixedFee: 4,
      notes: null,
      active: true,
      shippingTableCount: 0,
      feeTableCount: 1,
      createdAt: "2026-12-14T00:00:00.000Z",
      updatedAt: "2026-12-14T00:00:00.000Z",
      shippingTables: [],
      feeTables: [feeTableDto],
    };

    const product = {
      id: 1,
      sku: "SKU-FEE-1",
      ean: null,
      name: "Produto Taxa Variável",
      brand: null,
      category: null,
      supplier: null,
      weight: 0.3,
      width: null,
      length: null,
      height: null,
      costPrice: 50,
      competitorPrice: null,
      minMarginPercent: null,
      effectiveCostPrice: 50,
      costSource: "base" as const,
      isKit: false,
      kitItems: [],
      activeNegotiationPrice: null,
      createdAt: "2026-12-14T00:00:00.000Z",
      updatedAt: "2026-12-14T00:00:00.000Z",
    };

    const matrix = buildSkuPlatformMatrix({
      products: [product],
      platforms: [platform],
      savedPrices: [
        {
          id: 1,
          productId: 1,
          platformId: 30,
          shippingTableId: null,
          feeTableId: 501,
          salePrice: 150,
          customFreight: 0,
          offerOptionalFreeShipping: false,
          updatedAt: "2026-12-14T00:00:00.000Z",
        },
      ],
    });
    // Na faixa 100..199.99 da Shopee: 150 * 14% + 20 = 41
    assert.equal(matrix.rows[0].cellsByPlatformId[30].feeValue, 41);

    const recalculated = recalculatePricingTableItems({
      table: {
        id: 90,
        name: "Tabela Shopee 2026",
        description: null,
        platformId: 30,
        platform: {
          id: 30,
          name: "Shopee",
          slug: "shopee",
          color: "#ee4d2d",
        },
        shippingTableId: null,
        shippingTableName: null,
        feeTableId: 501,
        feeTableName: feeTableDto.name,
        tableTypeId: null,
        tableTypeName: null,
        pricingTypeId: null,
        pricingTypeName: null,
        commissionRate: 0,
        fixedFee: 0,
        taxRateOnCost: 10,
        defaultFreight: 0,
        pricingMode: "margin",
        targetMargin: 15,
        enableOtherAdditions: false,
        otherAdditionsType: "fixed",
        defaultOtherAdditions: 0,
        enableOtherDiscounts: false,
        otherDiscountsType: "fixed",
        defaultOtherDiscounts: 0,
        createdByName: "Admin",
        itemCount: 1,
        items: [
          {
            id: 1,
            productId: 1,
            salePrice: 95,
            snapshotCostPrice: 40,
            customFreight: 0,
            offerOptionalFreeShipping: false,
            otherAdditions: null,
            otherDiscounts: null,
          },
        ],
        createdAt: "2026-12-14T00:00:00.000Z",
        updatedAt: "2026-12-14T00:00:00.000Z",
      },
      productsById: new Map([[product.id, product]]),
      platformsWithShipping: new Map([[platform.id, platform]]),
    });
    assert.ok(recalculated[0].salePrice >= 100);
    assert.equal(recalculated[0].snapshotCostPrice, 50);

    const report = buildManagerReport({
      products: [product],
      platforms: [platform],
      savedPrices: [
        {
          id: 1,
          productId: 1,
          platformId: 30,
          shippingTableId: null,
          feeTableId: 501,
          salePrice: 150,
          customFreight: 0,
          offerOptionalFreeShipping: false,
          updatedAt: "2026-12-14T00:00:00.000Z",
        },
      ],
      pricingTables: [],
      negotiations: [],
    });
    assert.equal(report.productRows[0].feeValue, 41);
  });

  it("valida schemas de tabela de taxas, faixas e presets", () => {
    const validTable = feeTableCreateSchema.parse({
      name: "TikTok Programa Frete",
      sellerType: "geral",
      extraPercentRate: 6,
      extraPercentMaxCap: 50,
    });
    assert.equal(validTable.extraPercentMaxCap, 50);

    const validRule = feeRuleSchema.parse({
      priceMin: 80,
      priceMax: 99.99,
      commissionRate: 14,
      fixedFee: 16,
    });
    assert.equal(validRule.fixedFee, 16);

    const invalidRule = feeRuleSchema.safeParse({
      priceMin: 100,
      priceMax: 50,
      commissionRate: 14,
      fixedFee: 16,
    });
    assert.equal(invalidRule.success, false);

    assert.ok(
      feeTablePresetSchema.safeParse({ presetId: "shopee-2026-cnpj" }).success
    );
    assert.equal(
      feeTablePresetSchema.safeParse({ presetId: "inexistente" }).success,
      false
    );
  });
});

describe("Gestão de Estoque, Diagnóstico IA e Integração Mercado Livre", () => {
  it("calcula estoque virtual de kit pelo componente limitante, explosão de baixa e CMP", () => {
    const availMap = new Map<number, number>([
      [1, 15],
      [2, 9],
    ]);
    const kitSpecs = [
      { componentProductId: 1, quantity: 3 }, // suporta 5 kits
      { componentProductId: 2, quantity: 2 }, // suporta 4 kits (limitante!)
    ];
    const kitStock = computeKitAvailableStock(kitSpecs, availMap);
    assert.equal(kitStock.available, 4);
    assert.equal(kitStock.limitingComponentId, 2);

    const plan = buildKitDeductionPlan(kitSpecs, 3);
    assert.deepEqual(plan, [
      { componentProductId: 1, quantity: 9 },
      { componentProductId: 2, quantity: 6 },
    ]);

    // CMP: 10 un. a R$ 20,00 + entrada de 10 un. a R$ 30,00 = R$ 25,00
    assert.equal(computeWeightedAverageCost(10, 20, 10, 30), 25);

    const summaries = computeEffectiveStockSummary(
      [
        {
          id: 1,
          sku: "COMP-A",
          ean: null,
          name: "Componente A",
          brand: null,
          category: null,
          supplier: null,
          weight: 0.2,
          width: null,
          length: null,
          height: null,
          costPrice: 20,
          competitorPrice: null,
          minMarginPercent: null,
          effectiveCostPrice: 20,
          costSource: "base",
          isKit: false,
          kitItems: [],
          activeNegotiationPrice: null,
          createdAt: "",
          updatedAt: "",
        },
        {
          id: 2,
          sku: "COMP-B",
          ean: null,
          name: "Componente B",
          brand: null,
          category: null,
          supplier: null,
          weight: 0.2,
          width: null,
          length: null,
          height: null,
          costPrice: 10,
          competitorPrice: null,
          minMarginPercent: null,
          effectiveCostPrice: 10,
          costSource: "base",
          isKit: false,
          kitItems: [],
          activeNegotiationPrice: null,
          createdAt: "",
          updatedAt: "",
        },
        {
          id: 3,
          sku: "KIT-AB",
          ean: null,
          name: "Kit A + B",
          brand: null,
          category: null,
          supplier: null,
          weight: 0.4,
          width: null,
          length: null,
          height: null,
          costPrice: 0,
          competitorPrice: null,
          minMarginPercent: null,
          effectiveCostPrice: 30,
          costSource: "kit_components",
          isKit: true,
          kitItems: [
            {
              id: 1,
              componentProductId: 1,
              quantity: 1,
              component: {
                id: 1,
                sku: "COMP-A",
                ean: null,
                name: "Componente A",
                weight: 0.2,
                width: null,
                length: null,
                height: null,
                costPrice: 20,
                effectiveCostPrice: 20,
              },
            },
            {
              id: 2,
              componentProductId: 2,
              quantity: 2,
              component: {
                id: 2,
                sku: "COMP-B",
                ean: null,
                name: "Componente B",
                weight: 0.2,
                width: null,
                length: null,
                height: null,
                costPrice: 10,
                effectiveCostPrice: 10,
              },
            },
          ],
          activeNegotiationPrice: null,
          createdAt: "",
          updatedAt: "",
        },
      ],
      [
        {
          id: 10,
          productId: 1,
          warehouseId: 1,
          quantityOnHand: 10,
          quantityReserved: 2,
          availableQuantity: 8,
          channelAvailableQuantity: 7,
          minStock: 3,
          safetyBuffer: 1,
          averageCost: 20,
          updatedAt: "",
        },
        {
          id: 11,
          productId: 2,
          warehouseId: 1,
          quantityOnHand: 6,
          quantityReserved: 0,
          availableQuantity: 6,
          channelAvailableQuantity: 6,
          minStock: 10,
          safetyBuffer: 0,
          averageCost: 10,
          updatedAt: "",
        },
      ]
    );

    const kitSum = summaries.find((s) => s.productId === 3)!;
    // COMP-A disponivel 8 (1/kit = 8), COMP-B disponivel 6 (2/kit = 3)
    assert.equal(kitSum.available, 3);
    assert.equal(kitSum.limitingComponentSku, "COMP-B");
    const compBSum = summaries.find((s) => s.productId === 2)!;
    assert.equal(compBSum.status, "low_stock");
  });

  it("valida toggle enableInventoryManagement nos parâmetros e schemas de movimentação/depósito", () => {
    const parsedParams = systemParametersSchema.parse({
      useVolumetricWeight: true,
      volumetricDivisor: 6000,
      defaultPricingMode: "margin",
      defaultTaxRateOnCost: 10,
      defaultTargetMargin: 20,
      defaultTargetMarkup: 50,
      defaultTargetMarkupFactor: 2,
      priceRoundingMode: "none",
      lowMarginThreshold: 15,
      negotiationExpiryWarningDays: 7,
      defaultPageSize: 25,
      enableInventoryManagement: false,
      aiModel: "google/gemini-2.5-flash",
      mlAutoSyncStock: false,
    });
    assert.equal(parsedParams.enableInventoryManagement, false);

    const validWh = warehouseCreateSchema.parse({
      name: "ML Full Cajamar",
      type: "ml_full",
    });
    assert.equal(validWh.type, "ml_full");

    const invalidTransfer = stockMovementCreateSchema.safeParse({
      productId: 1,
      warehouseId: 2,
      destinationWarehouseId: 2,
      type: "TRANSFER",
      quantity: 5,
    });
    assert.equal(invalidTransfer.success, false);
  });

  it("gera diagnóstico determinístico respeitando flag de estoque e detectando prejuízos", () => {
    const report = buildManagerReport({
      products: [
        {
          id: 1,
          sku: "SKU-DIAG-1",
          ean: null,
          name: "Produto Prejuízo",
          brand: null,
          category: null,
          supplier: null,
          weight: 0.3,
          width: null,
          length: null,
          height: null,
          costPrice: 50,
          competitorPrice: 70,
          minMarginPercent: 15,
          effectiveCostPrice: 50,
          costSource: "base",
          isKit: false,
          kitItems: [],
          activeNegotiationPrice: null,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      platforms: [
        {
          id: 1,
          name: "Mercado Livre",
          slug: "mercado-livre",
          color: "#eab308",
          logoDataUrl: null,
          commissionRate: 16,
          fixedFee: 6,
          notes: null,
          active: true,
          shippingTableCount: 0,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
          shippingTables: [],
        },
      ],
      savedPrices: [
        {
          id: 1,
          productId: 1,
          platformId: 1,
          shippingTableId: null,
          salePrice: 80,
          customFreight: 25,
          offerOptionalFreeShipping: false,
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
      ],
      pricingTables: [],
      negotiations: [],
    });

    const stockStub = [
      {
        productId: 1,
        sku: "SKU-DIAG-1",
        ean: null,
        name: "Produto Prejuízo",
        isKit: false,
        effectiveCostPrice: 50,
        onHand: 0,
        reserved: 0,
        available: 0,
        channelAvailable: 0,
        minStock: 5,
        safetyBuffer: 0,
        averageCost: 50,
        inventoryValue: 0,
        status: "out_of_stock" as const,
        limitingComponentSku: null,
      },
    ];

    const sampleCliff = analyzeSinglePriceCliff({
      product: {
        id: 1,
        sku: "SKU-DIAG-1",
        name: "Produto Prejuízo",
        effectiveCostPrice: 50,
        weight: 0.3,
        width: null,
        length: null,
        height: null,
        competitorPrice: 70,
      },
      platform: {
        id: 2,
        name: "Shopee",
        color: "#ee4d2d",
        commissionRate: 20,
        fixedFee: 4.5,
      },
      salePrice: 82,
      feeTable: toFeeTableCalculationInput(getFeePresetById("shopee-2026-cnpj")!),
      shippingTableStandard: null,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });

    const withStock = buildDeterministicDiagnostics({
      report,
      stockSummaries: stockStub,
      priceCliffOpportunities: sampleCliff ? [sampleCliff] : [],
      enableInventoryManagement: true,
    });
    assert.ok(withStock.findings.some((f) => f.category === "inventory"));
    assert.ok(withStock.findings.some((f) => f.category === "tax_cliff"));

    const withoutStock = buildDeterministicDiagnostics({
      report,
      stockSummaries: stockStub,
      enableInventoryManagement: false,
    });
    assert.equal(
      withoutStock.findings.some((f) => f.category === "inventory"),
      false
    );
  });

  it("criptografa/descriptografa tokens OAuth, gera PKCE e vincula anúncios ML por SKU/EAN", () => {
    const token = "APP_USR-123456-abcdef";
    const encrypted = encryptSecret(token);
    assert.notEqual(encrypted, token);
    assert.equal(decryptSecret(encrypted), token);

    const pkce = generatePkcePair();
    assert.ok(pkce.codeVerifier.length >= 40);
    assert.ok(pkce.codeChallenge.length >= 40);

    const authUrl = buildMlAuthUrl({
      clientId: "99999",
      redirectUri: "https://app.example.com/api/integrations/mercadolivre/callback",
      state: "xyz",
      codeChallenge: pkce.codeChallenge,
    });
    assert.ok(authUrl.includes("auth.mercadolivre.com.br/authorization"));
    assert.ok(authUrl.includes("code_challenge_method=S256"));

    const catalog = [
      { id: 10, sku: "SKU-001", ean: "7891000000018" },
      { id: 20, sku: "SKU-002", ean: "7891000000025" },
    ];
    assert.equal(
      matchListingToProduct({ sellerSku: "sku-001", gtin: null }, catalog),
      10
    );
    assert.equal(
      matchListingToProduct(
        { sellerSku: "OUTRO", gtin: "7891000000025" },
        catalog
      ),
      20
    );
    assert.equal(
      matchListingToProduct({ sellerSku: "INEXISTENTE", gtin: null }, catalog),
      null
    );
  });

  it("prioriza chave gratuita do Google Gemini sobre VERCEL_OIDC_TOKEN e extrai modelo", () => {
    const googleDirect = detectAiProvider({
      GOOGLE_GENERATIVE_AI_API_KEY: "AIza-fake-key",
      VERCEL_OIDC_TOKEN: "oidc-auto-token",
    });
    assert.equal(googleDirect.configured, true);
    assert.equal(googleDirect.provider, "google_direct");

    const geminiAlias = detectAiProvider({
      GEMINI_API_KEY: "AIza-alias-key",
    });
    assert.equal(geminiAlias.provider, "google_direct");

    const gatewayOnly = detectAiProvider({
      VERCEL_OIDC_TOKEN: "oidc-auto-token",
    });
    assert.equal(gatewayOnly.provider, "ai_gateway");

    const unconfigured = detectAiProvider({});
    assert.equal(unconfigured.configured, false);
    assert.equal(unconfigured.provider, "none");

    assert.equal(
      normalizeAiModel("google/gemini-3-flash"),
      "google/gemini-3-flash-preview"
    );
    assert.equal(
      extractGoogleModelName("google/gemini-3-flash"),
      "gemini-3-flash-preview"
    );
    assert.equal(
      extractGoogleModelName("google/gemini-2.5-flash-lite"),
      "gemini-2.5-flash-lite"
    );
    assert.equal(extractGoogleModelName("openai/gpt-5.4"), "gemini-2.5-flash");

    // Compactadores de IA devem remover qualquer imagem base64 (platformLogoDataUrl)
    const fakeLogo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...";
    const compactMetrics = compactPlatformMetricsForAi([
      {
        platformId: 1,
        platformName: "Shopee",
        platformColor: "#ee4d2d",
        platformLogoDataUrl: fakeLogo,
        active: true,
        commissionRate: 20,
        fixedFee: 4.5,
        shippingTableCount: 0,
        pricedCount: 1,
        unpricedCount: 0,
        averageSalePrice: 80,
        averageCost: 30,
        averageFee: 20.5,
        averageFreight: 0,
        averageGrossProfit: 29.5,
        averageNetProfit: 26.5,
        averageMarginPercent: 33.1,
        minMarginPercent: 33.1,
        maxMarginPercent: 33.1,
        negativeProfitCount: 0,
        lowMarginCount: 0,
        healthyCount: 1,
      },
    ]);
    assert.equal(JSON.stringify(compactMetrics).includes("data:image"), false);

    const compactRows = compactProductRowsForAi([
      {
        key: "current-1-1",
        productId: 1,
        sku: "SKU-1",
        ean: null,
        productName: "Produto",
        brand: null,
        category: null,
        supplier: null,
        competitorPrice: null,
        minMarginPercent: null,
        aboveCompetitor: false,
        belowMinMargin: false,
        isKit: false,
        costSource: "base",
        platformId: 1,
        platformName: "Shopee",
        platformColor: "#ee4d2d",
        platformLogoDataUrl: fakeLogo,
        sourceLabel: "Shopee",
        pricingTableId: null,
        costPrice: 30,
        baseCostPrice: 30,
        salePrice: 80,
        feeValue: 20.5,
        freightValue: 0,
        otherAdditionsValue: 0,
        otherDiscountsValue: 0,
        grossProfit: 29.5,
        netProfit: 26.5,
        profitMarginPercent: 33.1,
        markupPercent: 88.3,
        markupFactor: 2.67,
        status: "healthy",
      },
    ]);
    assert.equal(JSON.stringify(compactRows).includes("data:image"), false);

    // Tradução amigável de erros de cota e modelo inválido
    const quotaMsg = formatAiStreamErrorMessage(
      new Error("You exceeded your current quota (429 RESOURCE_EXHAUSTED)")
    );
    assert.ok(quotaMsg.includes("40 segundos"));
    assert.ok(quotaMsg.includes("Gemini 2.5 Flash-Lite"));

    const notFoundMsg = formatAiStreamErrorMessage(
      new Error("models/gemini-3-flash is not found for API version v1beta")
    );
    assert.ok(notFoundMsg.includes("Gemini 2.5 Flash"));
  });

  it("limita pool do Prisma em produção/serverless preservando URLs Accelerate e explicitamente configuradas", () => {
    const prodUrl = buildPrismaDatasourceUrl(
      "postgresql://user:pass@db.example.com:5432/app?sslmode=require",
      { NODE_ENV: "production", VERCEL: "1" }
    );
    assert.ok(prodUrl);
    const parsedProd = new URL(prodUrl);
    assert.equal(parsedProd.searchParams.get("connection_limit"), "1");
    assert.equal(parsedProd.searchParams.get("pool_timeout"), "30");

    const explicitUrl = buildPrismaDatasourceUrl(
      "postgresql://user:pass@db.example.com:5432/app?connection_limit=5",
      { NODE_ENV: "production" }
    );
    assert.ok(explicitUrl?.includes("connection_limit=5"));

    const accelerateUrl = buildPrismaDatasourceUrl(
      "prisma+postgres://accelerate.prisma-data.net/?api_key=abc",
      { NODE_ENV: "production", VERCEL: "1" }
    );
    assert.equal(
      accelerateUrl,
      "prisma+postgres://accelerate.prisma-data.net/?api_key=abc"
    );

    const devUrl = buildPrismaDatasourceUrl(
      "postgresql://user:pass@localhost:5432/app",
      { NODE_ENV: "development" }
    );
    assert.equal(devUrl, "postgresql://user:pass@localhost:5432/app");
  });
});

describe("Importação de Planilha de Estoque", () => {
  it("faz round-trip completo de geração e leitura de planilha .xlsx", async () => {
    const buffer = await buildInventoryTemplateXlsx([
      {
        sku: "SKU-EST-01",
        quantity: 42,
        warehouse: "Estoque Principal",
        minStock: 10,
        safetyBuffer: 2,
        unitCost: 29.9,
        notes: "Inventário dezembro",
      },
      {
        sku: "SKU-EST-02",
        quantity: 0,
        warehouse: "Mercado Livre Full",
        minStock: 5,
        safetyBuffer: 0,
        unitCost: null,
        notes: "Zerado",
      },
    ]);

    const parsed = await parseInventorySpreadsheet(buffer, "modelo-estoque.xlsx");
    assert.equal(parsed.length, 2);

    assert.equal(parsed[0].sku, "SKU-EST-01");
    assert.equal(parsed[0].quantity, 42);
    assert.equal(parsed[0].warehouse, "Estoque Principal");
    assert.equal(parsed[0].minStock, 10);
    assert.equal(parsed[0].safetyBuffer, 2);
    assert.equal(parsed[0].unitCost, 29.9);
    assert.equal(parsed[0].notes, "Inventário dezembro");
    assert.equal(parsed[0].parseError, null);

    assert.equal(parsed[1].sku, "SKU-EST-02");
    assert.equal(parsed[1].quantity, 0);
    assert.equal(parsed[1].warehouse, "Mercado Livre Full");
    assert.equal(parsed[1].minStock, 5);
    assert.equal(parsed[1].safetyBuffer, 0);
    assert.equal(parsed[1].unitCost, null);
    assert.equal(parsed[1].parseError, null);
  });

  it("faz round-trip de modelo .csv com BOM e ponto-e-vírgula", async () => {
    const csv = buildInventoryTemplateCsv([
      {
        sku: "SKU-CSV-1",
        quantity: 15,
        warehouse: "Estoque Principal",
        minStock: 4,
        safetyBuffer: 1,
        unitCost: 45.5,
        notes: "Lote A",
      },
    ]);

    const parsed = await parseInventorySpreadsheet(
      Buffer.from(csv, "utf-8"),
      "estoque.csv"
    );
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].sku, "SKU-CSV-1");
    assert.equal(parsed[0].quantity, 15);
    assert.equal(parsed[0].unitCost, 45.5);
    assert.equal(parsed[0].parseError, null);
  });

  it("sinaliza erros para SKU vazio, quantidade negativa/fracionada e custo inválido", async () => {
    const csv = [
      "SKU;Quantidade;Deposito;Estoque Minimo;Buffer Seguranca;Custo Unitario;Observacoes",
      ";10;Estoque Principal;2;1;20,00;Sem SKU",
      "SKU-NEG;-5;Estoque Principal;2;1;20,00;Negativo",
      "SKU-FRAC;10,5;Estoque Principal;2;1;20,00;Fracionado",
      "SKU-COST;10;Estoque Principal;2;1;abc;Custo invalido",
    ].join("\n");

    const parsed = await parseInventorySpreadsheet(
      Buffer.from(csv, "utf-8"),
      "erros.csv"
    );
    assert.equal(parsed.length, 4);
    assert.equal(parsed[0].parseError, "SKU em branco.");
    assert.ok(parsed[1].parseError?.includes("Quantidade inválida"));
    assert.ok(parsed[2].parseError?.includes("Quantidade inválida"));
    assert.equal(parsed[3].parseError, "Custo unitário inválido.");
  });
});

describe("Parâmetros Expandidos (Imposto s/ Venda, Frete Grátis e Governança)", () => {
  it("calcula e converge imposto sobre preço de venda (taxBaseMode: sale) vs sobre custo (cost)", () => {
    const costResult = calculatePricingRow({
      costPrice: 50,
      salePrice: 100,
      commissionRate: 15,
      fixedFee: 5,
      freight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });
    // L. Bruto = 100 - 50 - 20 - 10 = 20; imposto 10% s/ custo = 5; Líq = 15
    assert.equal(costResult.grossProfit, 20);
    assert.equal(costResult.taxOnCostValue, 5);
    assert.equal(costResult.netProfit, 15);

    const saleResult = calculatePricingRow({
      costPrice: 50,
      salePrice: 100,
      commissionRate: 15,
      fixedFee: 5,
      freight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "sale",
    });
    // imposto 10% s/ venda = 10; Líq = 20 - 10 = 10
    assert.equal(saleResult.taxOnCostValue, 10);
    assert.equal(saleResult.netProfit, 10);
    assert.equal(saleResult.profitMarginPercent, 10);

    const suggestedMarginSale = suggestSalePrice({
      pricingMode: "margin",
      costPrice: 50,
      targetValue: 20,
      commissionRate: 15,
      fixedFee: 5,
      fallbackFreight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "sale",
    });
    assert.ok(suggestedMarginSale !== null);
    const checkMargin = calculatePricingRow({
      costPrice: 50,
      salePrice: suggestedMarginSale!,
      commissionRate: 15,
      fixedFee: 5,
      freight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "sale",
    });
    assert.ok(Math.abs(checkMargin.profitMarginPercent - 20) <= 0.1);

    const suggestedMarkupSale = suggestSalePrice({
      pricingMode: "markup_net",
      costPrice: 50,
      targetValue: 40,
      commissionRate: 15,
      fixedFee: 5,
      fallbackFreight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "sale",
    });
    assert.ok(suggestedMarkupSale !== null);
    const checkMarkup = calculatePricingRow({
      costPrice: 50,
      salePrice: suggestedMarkupSale!,
      commissionRate: 15,
      fixedFee: 5,
      freight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "sale",
    });
    assert.ok(Math.abs(checkMarkup.markupPercent - 40) <= 0.1);
  });

  it("respeita overrides globais de limiar e tarifa mínima de frete grátis", () => {
    const [mlStandard, mlOptional] = buildMercadoLivreSeedTables();
    const stdBundle = {
      meta: {
        capHalfPriceBelow: mlStandard.capHalfPriceBelow,
        minCost: mlStandard.minCost,
        freeShippingMandatoryFrom: mlStandard.freeShippingMandatoryFrom,
      },
      rules: mlStandard.rules.map((r, i) => ({ id: i + 1, ...r })),
    };
    const optBundle = {
      meta: {
        capHalfPriceBelow: mlOptional.capHalfPriceBelow,
        minCost: mlOptional.minCost,
        freeShippingMandatoryFrom: mlOptional.freeShippingMandatoryFrom,
      },
      rules: mlOptional.rules.map((r, i) => ({ id: i + 1000, ...r })),
    };

    // Com override para limiar 99, preço R$ 85 fica como opcional (não obrigatório)
    const belowCustomThreshold = resolvePlatformShippingCost({
      standardTable: stdBundle,
      optionalFreeShippingTable: optBundle,
      offerOptionalFreeShipping: true,
      freeShippingOverrides: { mandatoryThreshold: 99, minCost: 15.5 },
      input: { price: 85, weightKg: 0.2 },
    });
    assert.equal(belowCustomThreshold.freeShippingStatus, "optional_enabled");
    assert.ok((belowCustomThreshold.finalCost ?? 0) >= 15.5);

    const aboveCustomThreshold = resolvePlatformShippingCost({
      standardTable: stdBundle,
      optionalFreeShippingTable: optBundle,
      offerOptionalFreeShipping: false,
      freeShippingOverrides: { mandatoryThreshold: 99, minCost: 15.5 },
      input: { price: 99.5, weightKg: 0.2 },
    });
    assert.equal(aboveCustomThreshold.freeShippingStatus, "mandatory");
  });

  it("preenche padrões exatos e valida intervalos dos novos campos de systemParametersSchema", () => {
    const parsedDefaults = systemParametersSchema.parse({
      useVolumetricWeight: true,
      volumetricDivisor: 6000,
      defaultPricingMode: "margin",
      defaultTaxRateOnCost: 10,
      defaultTargetMargin: 20,
      defaultTargetMarkup: 50,
      defaultTargetMarkupFactor: 2,
      priceRoundingMode: "none",
      lowMarginThreshold: 15,
      negotiationExpiryWarningDays: 7,
      defaultPageSize: 25,
    });

    assert.equal(parsedDefaults.taxBaseMode, "cost");
    assert.equal(parsedDefaults.freeShippingMandatoryThreshold, 79);
    assert.equal(parsedDefaults.freeShippingMinCost, 12.95);
    assert.equal(parsedDefaults.defaultPackagingCost, 0);
    assert.equal(parsedDefaults.blockNegativeMargin, false);
    assert.equal(parsedDefaults.allowNegativeStock, false);
    assert.equal(parsedDefaults.defaultMinStock, 0);
    assert.equal(parsedDefaults.defaultSafetyBuffer, 0);
    assert.equal(parsedDefaults.autoUpdateCostWithCmp, false);
    assert.equal(parsedDefaults.mlMaxPriceDropPercent, 0);
    assert.equal(parsedDefaults.enableAiCopilot, true);
    assert.equal(parsedDefaults.enableMarketplaceIntegrations, true);
    assert.equal(parsedDefaults.auditRetentionDays, 180);
    assert.equal(parsedDefaults.sessionExpirationDays, 7);
    assert.equal(parsedDefaults.forceDefaultPasswordChange, false);

    assert.throws(() =>
      systemParametersSchema.parse({
        ...parsedDefaults,
        auditRetentionDays: 10,
      })
    );
    assert.throws(() =>
      systemParametersSchema.parse({
        ...parsedDefaults,
        sessionExpirationDays: 120,
      })
    );
  });
});

describe("Contagem Mobile e Balanço de Estoque (QR Code)", () => {
  it("gera tokens únicos e hash SHA-256 determinístico", () => {
    const a = generateStockCountToken();
    const b = generateStockCountToken();
    assert.notEqual(a.token, b.token);
    assert.notEqual(a.tokenHash, b.tokenHash);
    assert.equal(hashStockCountToken(a.token), a.tokenHash);
    assert.equal(hashStockCountToken(`  ${a.token}  `), a.tokenHash);
  });

  it("identifica corretamente dispositivos mobile vs desktop", () => {
    assert.equal(isMobileUserAgent(null, "?1"), true);
    assert.equal(
      isMobileUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
      ),
      true
    );
    assert.equal(
      isMobileUserAgent(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"
      ),
      true
    );
    assert.equal(
      isMobileUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
        "?0"
      ),
      false
    );
    assert.equal(
      isMobileUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 Safari/605.1.15"
      ),
      false
    );
  });

  it("vincula código lido pela câmera por EAN exato, EAN sem zeros à esquerda e SKU", () => {
    const products = [
      { id: 1, sku: "SKU-ALFA", ean: "7891000000018" },
      { id: 2, sku: "SKU-BETA", ean: "0012345678905" },
      { id: 3, sku: "SKU-GAMA", ean: null },
    ];

    const byExactEan = matchScannedBarcodeToProduct("7891000000018", products);
    assert.equal(byExactEan?.product.id, 1);
    assert.equal(byExactEan?.matchedBy, "ean");

    const byUpcNoZeros = matchScannedBarcodeToProduct("12345678905", products);
    assert.equal(byUpcNoZeros?.product.id, 2);
    assert.equal(byUpcNoZeros?.matchedBy, "ean");

    const bySku = matchScannedBarcodeToProduct("sku-gama", products);
    assert.equal(bySku?.product.id, 3);
    assert.equal(bySku?.matchedBy, "sku");

    assert.equal(matchScannedBarcodeToProduct("9999999999999", products), null);
  });

  it("calcula conciliação de balanço com e sem zeroUncounted e overrides", () => {
    const allNonKitProducts = [
      { id: 1, sku: "SKU-1", ean: null, name: "Item 1" },
      { id: 2, sku: "SKU-2", ean: null, name: "Item 2" },
      { id: 3, sku: "SKU-3", ean: null, name: "Item 3" },
    ];
    const warehouseBalances = new Map([
      [1, 10],
      [2, 5],
      [3, 7],
    ]);
    const countedItems = [
      { productId: 1, countedQuantity: 10, scanCount: 10 },
      { productId: 2, countedQuantity: 8, scanCount: 2 },
    ];

    const partial = buildStockCountReconciliation({
      countedItems,
      warehouseBalances,
      allNonKitProducts,
      zeroUncounted: false,
    });
    assert.equal(partial.rows.length, 2);
    assert.equal(partial.summary.totalCountedSkus, 2);
    assert.equal(partial.summary.totalCountedUnits, 18);
    assert.equal(partial.summary.divergentSkus, 1);
    assert.equal(partial.summary.surplusUnits, 3);
    assert.equal(partial.summary.shortageUnits, 0);
    assert.equal(partial.summary.uncountedWithStockCount, 1);

    const fullWithOverride = buildStockCountReconciliation({
      countedItems,
      warehouseBalances,
      allNonKitProducts,
      zeroUncounted: true,
      overrides: new Map([[1, 9]]),
    });
    assert.equal(fullWithOverride.rows.length, 3);
    const row1 = fullWithOverride.rows.find((r) => r.productId === 1)!;
    const row3 = fullWithOverride.rows.find((r) => r.productId === 3)!;
    assert.equal(row1.countedQuantity, 9);
    assert.equal(row1.difference, -1);
    assert.equal(row1.status, "shortage");
    assert.equal(row3.wasCounted, false);
    assert.equal(row3.countedQuantity, 0);
    assert.equal(row3.difference, -7);
    assert.equal(fullWithOverride.summary.shortageUnits, 8);
    assert.equal(fullWithOverride.summary.surplusUnits, 3);
    assert.equal(fullWithOverride.summary.divergentSkus, 3);
  });

  it("valida schemas Zod de criação, leitura mobile e aplicação de balanço", () => {
    const created = stockCountCreateSchema.parse({ warehouseId: 1 });
    assert.equal(created.expiresInHours, 24);

    assert.equal(
      stockCountMobileItemSchema.parse({ action: "start" }).action,
      "start"
    );
    const scan = stockCountMobileItemSchema.parse({
      action: "scan",
      code: "7891000000018",
      delta: 3,
    });
    assert.equal(scan.action, "scan");
    assert.throws(() =>
      stockCountMobileItemSchema.parse({ action: "scan", code: "", delta: 1 })
    );

    const apply = stockCountApplySchema.parse({
      zeroUncounted: true,
      overrides: [{ productId: 1, countedQuantity: 12 }],
    });
    assert.equal(apply.zeroUncounted, true);
    assert.equal(apply.overrides.length, 1);
  });
});

describe("Suite 26 — Otimizador de Degraus de Preço e Notificações", () => {
  const shopeePreset = getFeePresetById("shopee-2026-cnpj")!;
  const shopeeFeeTable = toFeeTableCalculationInput(shopeePreset);
  const tiktokPreset = getFeePresetById("tiktok-shop-2026-padrao")!;
  const tiktokFeeTable = toFeeTableCalculationInput(tiktokPreset);

  const baseProduct = {
    id: 1,
    sku: "SKU-CLIFF-1",
    ean: null,
    name: "Produto Teste Degrau",
    brand: null,
    category: null,
    supplier: null,
    weight: 0.4,
    width: 15,
    length: 15,
    height: 8,
    costPrice: 30,
    competitorPrice: null,
    minMarginPercent: null,
    effectiveCostPrice: 30,
    costSource: "base" as const,
    isKit: false,
    kitItems: [],
    activeNegotiationPrice: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };

  it("detecta Shopee 2026 CNPJ onde vender a R$ 79,99 lucra mais que R$ 82,00", () => {
    const opp = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 1,
        name: "Shopee",
        color: "#ee4d2d",
        commissionRate: 20,
        fixedFee: 4.5,
      },
      salePrice: 82,
      feeTable: shopeeFeeTable,
      shippingTableStandard: null,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });

    assert.ok(opp !== null);
    assert.equal(opp.direction, "lower_price");
    assert.equal(opp.suggestedPrice, 79.99);
    assert.equal(opp.netProfitGain, 4.97);
    assert.equal(opp.trigger, "fee_table");
    assert.ok(
      opp.breakEvenAbovePrice !== null &&
        opp.breakEvenAbovePrice >= 87.77 &&
        opp.breakEvenAbovePrice <= 87.8
    );

    const desc = formatPriceCliffNotificationDescription(opp);
    assert.ok(desc.includes("SKU-CLIFF-1"));
    assert.ok(desc.includes("vendendo mais barato"));
  });

  it("detecta degraus de R$ 100 e R$ 200 na Shopee e não gera falso positivo em R$ 79,99", () => {
    const opp100 = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 1,
        name: "Shopee",
        color: "#ee4d2d",
        commissionRate: 14,
        fixedFee: 20,
      },
      salePrice: 102,
      feeTable: shopeeFeeTable,
      shippingTableStandard: null,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });
    assert.ok(opp100 !== null);
    assert.equal(opp100.direction, "lower_price");
    assert.equal(opp100.suggestedPrice, 99.99);

    const opp200 = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 1,
        name: "Shopee",
        color: "#ee4d2d",
        commissionRate: 14,
        fixedFee: 26,
      },
      salePrice: 203,
      feeTable: shopeeFeeTable,
      shippingTableStandard: null,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });
    assert.ok(opp200 !== null);
    assert.equal(opp200.direction, "lower_price");
    assert.equal(opp200.suggestedPrice, 199.99);

    const okPrice = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 1,
        name: "Shopee",
        color: "#ee4d2d",
        commissionRate: 20,
        fixedFee: 4.5,
      },
      salePrice: 79.99,
      feeTable: shopeeFeeTable,
      shippingTableStandard: null,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });
    assert.equal(okPrice, null);
  });

  it("detecta degrau de frete obrigatório no Mercado Livre (R$ 82,00 -> R$ 78,99)", () => {
    const mlSeed = buildMercadoLivreSeedTables();
    const mlStandardRaw = mlSeed[0];
    const mlStandardTable = {
      id: 10,
      platformId: 2,
      name: mlStandardRaw.name,
      slug: mlStandardRaw.slug,
      description: mlStandardRaw.description,
      reputationLevel: mlStandardRaw.reputationLevel ?? null,
      shippingType: "padrao" as const,
      capHalfPriceBelow: mlStandardRaw.capHalfPriceBelow,
      minCost: mlStandardRaw.minCost,
      freeShippingMandatoryFrom: mlStandardRaw.freeShippingMandatoryFrom,
      volumetricMode: "global" as const,
      volumetricDivisor: null,
      active: true,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      rules: mlStandardRaw.rules.map((rule, idx) => ({
        id: idx + 1,
        tableId: 10,
        ...rule,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      })),
    };

    const opp = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 2,
        name: "Mercado Livre",
        color: "#ffe600",
        commissionRate: 12,
        fixedFee: 6,
      },
      salePrice: 82,
      feeTable: null,
      shippingTableStandard: mlStandardTable,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });

    assert.ok(opp !== null);
    assert.equal(opp.direction, "lower_price");
    assert.equal(opp.suggestedPrice, 78.99);
    assert.equal(opp.trigger, "shipping_table");
    assert.equal(opp.netProfitGain, 2.95);
  });

  it("detecta degrau ascendente no TikTok Shop (R$ 48,00 -> R$ 50,00) e ignora taxas lineares", () => {
    const opp = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 3,
        name: "TikTok Shop",
        color: "#111111",
        commissionRate: 10,
        fixedFee: 4,
      },
      salePrice: 48,
      feeTable: tiktokFeeTable,
      shippingTableStandard: null,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });

    assert.ok(opp !== null);
    assert.equal(opp.direction, "raise_price");
    assert.equal(opp.suggestedPrice, 50);
    assert.equal(opp.netProfitGain, 1.8);

    const linear = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 4,
        name: "Loja Própria",
        color: "#2563eb",
        commissionRate: 12,
        fixedFee: 5,
      },
      salePrice: 82,
      feeTable: null,
      shippingTableStandard: null,
      shippingTableOptional: null,
      customFreight: 15,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });
    assert.equal(linear, null);
  });

  it("deduplica preços idênticos entre savedPrices e pricingTables", () => {
    const platform = {
      id: 1,
      name: "Shopee",
      slug: "shopee",
      color: "#ee4d2d",
      logoDataUrl: null,
      commissionRate: 20,
      fixedFee: 4.5,
      notes: null,
      active: true,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      shippingTables: [],
      feeTables: [
        {
          id: 50,
          platformId: 1,
          name: shopeePreset.name,
          slug: shopeePreset.slug,
          description: shopeePreset.description,
          sellerType: shopeePreset.sellerType,
          extraPercentRate: shopeePreset.extraPercentRate,
          extraPercentMaxCap: shopeePreset.extraPercentMaxCap,
          fixedFeeHalfPriceBelow: shopeePreset.fixedFeeHalfPriceBelow,
          active: true,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
          rules: shopeePreset.rules.map((r, i) => ({
            id: i + 1,
            tableId: 50,
            ...r,
            createdAt: "2026-12-01T00:00:00.000Z",
            updatedAt: "2026-12-01T00:00:00.000Z",
          })),
        },
      ],
    };

    const savedPrices = [
      {
        id: 1,
        productId: 1,
        platformId: 1,
        shippingTableId: null,
        feeTableId: 50,
        salePrice: 82,
        customFreight: null,
        offerOptionalFreeShipping: false,
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const pricingTables = [
      {
        id: 7,
        name: "Campanha A",
        description: null,
        platformId: 1,
        platform: { id: 1, name: "Shopee", slug: "shopee", color: "#ee4d2d" },
        shippingTableId: null,
        shippingTableName: null,
        feeTableId: 50,
        feeTableName: shopeePreset.name,
        tableTypeId: null,
        tableTypeName: null,
        pricingTypeId: null,
        pricingTypeName: null,
        commissionRate: 20,
        fixedFee: 4.5,
        taxRateOnCost: 10,
        defaultFreight: 0,
        pricingMode: "margin" as const,
        targetMargin: 20,
        enableOtherAdditions: false,
        otherAdditionsType: "fixed" as const,
        defaultOtherAdditions: 0,
        enableOtherDiscounts: false,
        otherDiscountsType: "fixed" as const,
        defaultOtherDiscounts: 0,
        createdByName: "Admin",
        itemCount: 2,
        items: [
          // Mesmo preço de savedPrices -> deduplicado
          {
            id: 1,
            productId: 1,
            salePrice: 82,
            snapshotCostPrice: 30,
            customFreight: null,
            offerOptionalFreeShipping: false,
            otherAdditions: null,
            otherDiscounts: null,
          },
          // Preço diferente -> mantido com pricingTableId = 7
          {
            id: 2,
            productId: 1,
            salePrice: 102,
            snapshotCostPrice: 30,
            customFreight: null,
            offerOptionalFreeShipping: false,
            otherAdditions: null,
            otherDiscounts: null,
          },
        ],
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const list = findPriceCliffOpportunities({
      products: [baseProduct],
      platforms: [platform],
      savedPrices,
      pricingTables,
      defaultTaxRateOnCost: 10,
      taxBaseMode: "cost",
    });

    assert.equal(list.length, 2);
    assert.ok(list.some((o) => o.currentPrice === 82 && o.pricingTableId === null));
    assert.ok(list.some((o) => o.currentPrice === 102 && o.pricingTableId === 7));

    const summary = summarizePriceCliffOpportunities(list);
    assert.equal(summary.totalCount, 2);
    assert.equal(summary.lowerPriceCount, 2);
    assert.equal(summary.raisePriceCount, 0);
  });

  it("gera notificação de oportunidade ordenada entre warning e info e alimenta diagnóstico", () => {
    const opp = analyzeSinglePriceCliff({
      product: baseProduct,
      platform: {
        id: 1,
        name: "Shopee",
        color: "#ee4d2d",
        commissionRate: 20,
        fixedFee: 4.5,
      },
      salePrice: 82,
      feeTable: shopeeFeeTable,
      shippingTableStandard: null,
      shippingTableOptional: null,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    })!;

    const notifications = buildHeaderNotifications({
      usesDefaultPassword: false,
      expiredNegotiationsCount: 1,
      expiringSoonNegotiationsCount: 0,
      productsWithoutCostCount: 2,
      lossPricesCount: 0,
      priceCliffOpportunitiesCount: 1,
      priceCliffLowerCount: 1,
      priceCliffRaiseCount: 0,
      priceCliffBestSummary: formatPriceCliffNotificationDescription(opp),
      priceCliffHref: "/ia?tab=otimizador",
    });

    const ids = notifications.map((n) => n.id);
    assert.deepEqual(ids, [
      "expired-negotiations",
      "price-cliff-opportunities",
      "products-without-cost",
    ]);
    assert.equal(notifications[1].severity, "opportunity");
    assert.equal(notifications[1].href, "/ia?tab=otimizador");

    const report = buildManagerReport({
      products: [baseProduct],
      platforms: [],
      savedPrices: [],
      pricingTables: [],
      negotiations: [],
    });
    const diagnostics = buildDeterministicDiagnostics({
      report,
      priceCliffOpportunities: [opp],
      enableInventoryManagement: false,
    });
    const taxCliffFinding = diagnostics.findings.find(
      (f) => f.id === "diag-tax-cliff"
    );
    assert.ok(taxCliffFinding !== undefined);
    assert.equal(taxCliffFinding.href, "/ia?tab=otimizador");
    assert.ok(taxCliffFinding.metricValue?.includes("+"));
  });
});

describe("Suite 27 — Manual de Uso", () => {
  it("possui ao menos 15 guias íntegros com IDs únicos e permissões válidas", () => {
    assert.ok(MANUAL_SECTIONS.length >= 15);
    const validCategories = new Set(MANUAL_CATEGORIES.map((c) => c.id));
    const validPermissions = new Set<string>(ALL_PERMISSION_CODES);
    const seenIds = new Set<string>();

    for (const section of MANUAL_SECTIONS) {
      assert.equal(
        seenIds.has(section.id),
        false,
        `ID duplicado no manual: ${section.id}`
      );
      seenIds.add(section.id);
      assert.ok(
        validCategories.has(section.categoryId),
        `Categoria inválida em ${section.id}`
      );
      assert.ok(
        section.steps.length >= 2,
        `Seção ${section.id} deve ter ao menos 2 passos`
      );
      assert.ok(
        section.tips.length >= 1,
        `Seção ${section.id} deve ter ao menos 1 dica`
      );
      for (const perm of section.requiredPermissions) {
        assert.ok(
          validPermissions.has(perm),
          `Permissão inexistente ${perm} em ${section.id}`
        );
      }
    }
  });

  it("filtra seções por texto sem acento, palavra-chave e categoria", () => {
    const byAccentless = filterManualSections(MANUAL_SECTIONS, {
      query: "calculo",
    });
    assert.ok(byAccentless.some((s) => s.id === "calculadora"));

    const byPrecificacao = filterManualSections(MANUAL_SECTIONS, {
      query: "precificacao",
    });
    assert.ok(byPrecificacao.some((s) => s.id === "calculadora"));

    const byQrCode = filterManualSections(MANUAL_SECTIONS, {
      query: "qrcode",
    });
    assert.ok(byQrCode.some((s) => s.id === "contagem-mobile"));

    const byCubado = filterManualSections(MANUAL_SECTIONS, {
      query: "cubado",
    });
    assert.ok(byCubado.some((s) => s.id === "parametros"));
    assert.ok(byCubado.some((s) => s.id === "produtos-kits"));

    const byDegrau = filterManualSections(MANUAL_SECTIONS, {
      query: "degrau",
    });
    assert.ok(byDegrau.some((s) => s.id === "copiloto-ia"));

    const byShopee = filterManualSections(MANUAL_SECTIONS, {
      query: "shopee",
    });
    assert.ok(byShopee.some((s) => s.id === "plataformas-frete-taxas"));

    const onlyCatalog = filterManualSections(MANUAL_SECTIONS, {
      categoryId: "catalogo",
    });
    assert.ok(onlyCatalog.length > 0);
    assert.ok(onlyCatalog.every((s) => s.categoryId === "catalogo"));
  });

  it("filtra FAQs sem acento e retorna todas quando a busca está vazia", () => {
    assert.equal(filterManualFaqs(MANUAL_FAQS, "").length, MANUAL_FAQS.length);
    const filtered = filterManualFaqs(MANUAL_FAQS, "peso cubado");
    assert.ok(filtered.some((f) => f.id === "faq-peso-cubado"));
  });
});

describe("Suite 28 — Ads (ACOS/ROAS), Histórico, Ponto de Equilíbrio/ABC e Ajuda Contextual", () => {
  it("calcula Ads, Cupom, ACOS máximo e ROAS mínimo sem alterar o cálculo base quando zerados", () => {
    const base = calculatePricingRow({
      costPrice: 30,
      salePrice: 100,
      commissionRate: 15,
      fixedFee: 5,
      freight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
    });
    // Bruto = 100 - 30 - 20 - 10 = 40; Imposto = 3; Líq = 37
    assert.equal(base.adsValue, 0);
    assert.equal(base.couponDiscountValue, 0);
    assert.equal(base.netProfit, 37);
    assert.equal(base.maxBreakEvenAcosPercent, 37);
    assert.equal(base.minBreakEvenRoas, 2.7);

    const withAdsCoupon = calculatePricingRow({
      costPrice: 30,
      salePrice: 100,
      commissionRate: 15,
      fixedFee: 5,
      freight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
      adsRatePercent: 8,
      couponValue: 5,
      couponType: "fixed",
    });
    // Ads = 8, Cupom = 5 -> Bruto = 27 -> Líq = 24 -> antes do Ads = 32 (ACOS Máx 32%, ROAS 3.13x)
    assert.equal(withAdsCoupon.adsValue, 8);
    assert.equal(withAdsCoupon.couponDiscountValue, 5);
    assert.equal(withAdsCoupon.grossProfit, 27);
    assert.equal(withAdsCoupon.netProfit, 24);
    assert.equal(withAdsCoupon.maxBreakEvenAcosPercent, 32);
    assert.equal(withAdsCoupon.minBreakEvenRoas, 3.13);

    const suggested = suggestSalePrice({
      pricingMode: "margin",
      costPrice: 30,
      targetValue: 20,
      commissionRate: 15,
      fixedFee: 5,
      fallbackFreight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
      adsRatePercent: 8,
      couponValue: 5,
      couponType: "fixed",
    });
    assert.equal(suggested, 92.98);
    const check = calculatePricingRow({
      costPrice: 30,
      salePrice: suggested!,
      commissionRate: 15,
      fixedFee: 5,
      freight: 10,
      taxRateOnCost: 10,
      taxBaseMode: "cost",
      adsRatePercent: 8,
      couponValue: 5,
      couponType: "fixed",
    });
    assert.ok(Math.abs(check.profitMarginPercent - 20) <= 0.15);
  });

  it("calcula delta, resumo e pontos de gráfico do Histórico de Custos e Preços", () => {
    const d1 = computeHistoryDelta(40, 50);
    assert.equal(d1.deltaValue, 10);
    assert.equal(d1.deltaPercent, 25);

    const dInit = computeHistoryDelta(null, 35);
    assert.equal(dInit.deltaValue, null);
    assert.equal(dInit.deltaPercent, null);

    const entries = [
      {
        id: 2,
        productId: 1,
        sku: "SKU-H",
        productName: "Item H",
        platformId: null,
        platformName: null,
        platformColor: null,
        eventType: "cost_base" as const,
        previousValue: 40,
        newValue: 50,
        deltaValue: 10,
        deltaPercent: 25,
        source: "manual",
        notes: null,
        userId: null,
        userName: "Admin",
        createdAt: "2026-12-10T10:00:00.000Z",
      },
      {
        id: 1,
        productId: 1,
        sku: "SKU-H",
        productName: "Item H",
        platformId: null,
        platformName: null,
        platformColor: null,
        eventType: "cost_base" as const,
        previousValue: 50,
        newValue: 40,
        deltaValue: -10,
        deltaPercent: -20,
        source: "import",
        notes: null,
        userId: null,
        userName: "Admin",
        createdAt: "2026-12-01T10:00:00.000Z",
      },
      {
        id: 3,
        productId: 1,
        sku: "SKU-H",
        productName: "Item H",
        platformId: 1,
        platformName: "Shopee",
        platformColor: "#ee4d2d",
        eventType: "sale_price" as const,
        previousValue: 80,
        newValue: 89.9,
        deltaValue: 9.9,
        deltaPercent: 12.38,
        source: "calculator",
        notes: null,
        userId: null,
        userName: "Admin",
        createdAt: "2026-12-15T10:00:00.000Z",
      },
    ];

    const summary = buildPriceHistorySummary(entries);
    assert.equal(summary.totalEvents, 3);
    assert.equal(summary.costIncreases, 1);
    assert.equal(summary.costDecreases, 1);
    assert.equal(summary.priceChanges, 1);
    assert.equal(summary.costVariationPercent, 25);

    const chart = buildPriceHistoryChartPoints(entries);
    assert.equal(chart.costPoints.length, 2);
    assert.equal(chart.costPoints[0].id, 1);
    assert.equal(chart.costPoints[1].id, 2);
    assert.equal(chart.salePoints.length, 1);
  });

  it("calcula Ponto de Equilíbrio, Meta de Lucro, Curva ABC/D e valida schemas financeiros", () => {
    const fixedCosts = [
      {
        id: 1,
        name: "Aluguel",
        category: "estrutura" as const,
        amount: 600,
        active: true,
        notes: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 2,
        name: "ERP Antigo",
        category: "sistemas" as const,
        amount: 200,
        active: false,
        notes: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const mkRow = (
      productId: number,
      sku: string,
      salePrice: number,
      netProfit: number
    ) => ({
      key: `current-1-${productId}`,
      productId,
      sku,
      ean: null,
      productName: sku,
      brand: null,
      category: null,
      supplier: null,
      competitorPrice: null,
      minMarginPercent: null,
      aboveCompetitor: false,
      belowMinMargin: false,
      isKit: false,
      costSource: "base" as const,
      platformId: 1,
      platformName: "Shopee",
      platformColor: "#ee4d2d",
      platformLogoDataUrl: null,
      sourceLabel: "Shopee",
      pricingTableId: null,
      costPrice: 30,
      baseCostPrice: 30,
      salePrice,
      feeValue: 10,
      freightValue: 0,
      otherAdditionsValue: 0,
      otherDiscountsValue: 0,
      grossProfit: netProfit + 3,
      netProfit,
      profitMarginPercent: salePrice > 0 ? (netProfit / salePrice) * 100 : 0,
      markupPercent: 0,
      markupFactor: 0,
      status: (netProfit < 0 ? "negative" : "healthy") as "negative" | "healthy",
    });

    const productRows = [
      mkRow(1, "SKU-A", 100, 75),
      mkRow(2, "SKU-B", 100, 18),
      mkRow(3, "SKU-C", 100, 7),
      mkRow(4, "SKU-LOSS", 50, -10),
    ];

    // Modo unit_simulation (sem volumes estimados)
    const unitSim = calculateBreakEvenAndAbc({
      fixedCosts,
      productRows,
      salesEstimates: {},
    });
    assert.equal(unitSim.mode, "unit_simulation");
    assert.equal(unitSim.totalMonthlyFixedCosts, 600);
    assert.equal(unitSim.rows.find((r) => r.sku === "SKU-A")?.abcClass, "A");
    assert.equal(unitSim.rows.find((r) => r.sku === "SKU-B")?.abcClass, "A"); // prevShare 75% < 80%
    assert.equal(unitSim.rows.find((r) => r.sku === "SKU-C")?.abcClass, "B"); // prevShare 93% < 95%
    assert.equal(unitSim.rows.find((r) => r.sku === "SKU-LOSS")?.abcClass, "D");

    // Modo estimated_volume
    const estRes = calculateBreakEvenAndAbc({
      fixedCosts,
      productRows,
      salesEstimates: {
        [salesEstimateKey(1, 1)]: 10, // lucro 750
        [salesEstimateKey(2, 1)]: 5, // lucro 90
        [salesEstimateKey(3, 1)]: 5, // lucro 35
        [salesEstimateKey(4, 1)]: 2, // lucro -20
      },
      desiredMonthlyProfit: 400,
    });
    assert.equal(estRes.mode, "estimated_volume");
    assert.equal(estRes.totalProjectedProfit, 855);
    assert.equal(estRes.projectedOperatingResult, 255);
    assert.ok(estRes.breakEvenRevenue !== null && estRes.breakEvenRevenue > 0);
    assert.ok(estRes.breakEvenUnits !== null && estRes.breakEvenUnits > 0);
    assert.ok(
      estRes.targetRevenueWithDesiredProfit !== null &&
        estRes.targetRevenueWithDesiredProfit > estRes.breakEvenRevenue!
    );

    const parsedCost = monthlyFixedCostCreateSchema.parse({
      name: "Aluguel",
      category: "estrutura",
      amount: "2500.50",
    });
    assert.equal(parsedCost.amount, 2500.5);
    assert.equal(parsedCost.active, true);

    const parsedBatch = salesEstimatesBatchSchema.parse({
      items: [{ productId: 1, platformId: 1, monthlyQuantity: 10 }],
    });
    assert.equal(parsedBatch.items.length, 1);
  });

  it("mapeia rotas do sistema para a seção correta de ajuda contextual do Manual", () => {
    assert.equal(
      resolveManualSectionForPath("/calculadora")?.id,
      "calculadora"
    );
    assert.equal(
      resolveManualSectionForPath("/plataformas/12/taxas")?.id,
      "plataformas-frete-taxas"
    );
    assert.equal(
      resolveManualSectionForPath("/precificacao/historico")?.id,
      "historico-precos"
    );
    assert.equal(
      resolveManualSectionForPath("/financeiro/ponto-equilibrio")?.id,
      "ponto-equilibrio-abc"
    );
    assert.equal(resolveManualSectionForPath("/manual"), null);
  });
});

describe("Suite 29 — Navegação, Breadcrumbs e Paleta de Comandos (Ctrl+K)", () => {
  it("resolve breadcrumbs dinâmicos para rotas simples e aninhadas", () => {
    assert.deepEqual(resolveBreadcrumbsForPath("/"), [{ label: "Dashboard" }]);
    assert.deepEqual(resolveBreadcrumbsForPath("/plataformas/5/taxas"), [
      { label: "Plataformas", href: "/plataformas" },
      { label: "Tabelas de Taxas" },
    ]);
    assert.deepEqual(resolveBreadcrumbsForPath("/plataformas/5/frete"), [
      { label: "Plataformas", href: "/plataformas" },
      { label: "Tabelas de Frete" },
    ]);
    assert.deepEqual(resolveBreadcrumbsForPath("/precificacao/historico"), [
      { label: "Precificação" },
      { label: "Histórico de Preços" },
    ]);
    assert.deepEqual(resolveBreadcrumbsForPath("/financeiro/ponto-equilibrio"), [
      { label: "Visão Geral", href: "/" },
      { label: "Equilíbrio & Curva ABC" },
    ]);
    assert.deepEqual(resolveBreadcrumbsForPath("/calculadora"), [
      { label: "Precificação" },
      { label: "Calculadora" },
    ]);
    assert.deepEqual(resolveBreadcrumbsForPath("/manual"), [
      { label: "Ajuda" },
      { label: "Manual de Uso" },
    ]);
  });

  it("filtra itens da paleta de comandos sem acento e respeita limite máximo", () => {
    const sample = Array.from({ length: 20 }, (_, i) => ({
      id: `item-${i}`,
      title:
        i === 0
          ? "Calculadora de Precificação"
          : i === 1
            ? "Equilíbrio & Curva ABC"
            : i === 2
              ? "Histórico de Preços"
              : `Item ${i}`,
      subtitle: "Subtítulo",
      group: (i < 10 ? "Telas" : "Manual") as "Telas" | "Manual",
      href: `/rota-${i}`,
      keywords: i === 0 ? ["calculo", "shopee"] : [],
    }));

    assert.equal(filterCommandPaletteItems(sample, "").length, 16);
    assert.equal(
      filterCommandPaletteItems(sample, "calculo")[0]?.id,
      "item-0"
    );
    assert.equal(
      filterCommandPaletteItems(sample, "equilibrio")[0]?.id,
      "item-1"
    );
    assert.equal(
      filterCommandPaletteItems(sample, "historico")[0]?.id,
      "item-2"
    );
  });
});
