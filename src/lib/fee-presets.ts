import type {
  FeeRuleLike,
  FeeSellerType,
  FeeTableCalculationInput,
} from "./fees";

export type FeePresetId =
  | "shopee-2026-cnpj"
  | "shopee-2026-cpf-alto-volume"
  | "tiktok-shop-2026-padrao"
  | "tiktok-shop-2026-programa-frete";

export interface FeeTablePresetDefinition {
  id: FeePresetId;
  platformHint: string;
  shortLabel: string;
  name: string;
  slug: string;
  description: string;
  sellerType: FeeSellerType;
  extraPercentRate: number;
  extraPercentMaxCap: number | null;
  fixedFeeHalfPriceBelow: number | null;
  rules: Array<Omit<FeeRuleLike, "id">>;
}

export const FEE_TABLE_PRESETS: readonly FeeTablePresetDefinition[] = [
  {
    id: "shopee-2026-cnpj",
    platformHint: "Shopee",
    shortLabel: "Shopee 2026 (CNPJ / CPF ≤450)",
    name: "Shopee 2026 — CNPJ (e CPF até 450 pedidos/90d)",
    slug: "shopee-2026-cnpj",
    description:
      "Tabela oficial Shopee Brasil 2026 por faixa de preço. Abaixo de R$ 9,00, a taxa fixa corresponde a 50% do preço do item.",
    sellerType: "cnpj",
    extraPercentRate: 0,
    extraPercentMaxCap: null,
    fixedFeeHalfPriceBelow: 9,
    rules: [
      { priceMin: 0, priceMax: 79.99, commissionRate: 20, fixedFee: 4.5 },
      { priceMin: 80, priceMax: 99.99, commissionRate: 14, fixedFee: 16 },
      { priceMin: 100, priceMax: 199.99, commissionRate: 14, fixedFee: 20 },
      { priceMin: 200, priceMax: null, commissionRate: 14, fixedFee: 26 },
    ],
  },
  {
    id: "shopee-2026-cpf-alto-volume",
    platformHint: "Shopee",
    shortLabel: "Shopee 2026 (CPF >450)",
    name: "Shopee 2026 — CPF (> 450 pedidos em 90 dias)",
    slug: "shopee-2026-cpf-alto-volume",
    description:
      "Tabela Shopee Brasil 2026 para vendedores CPF acima de 450 pedidos em 90 dias (+R$ 3,00 por item). Abaixo de R$ 9,00 aplica regra de 50%.",
    sellerType: "cpf",
    extraPercentRate: 0,
    extraPercentMaxCap: null,
    fixedFeeHalfPriceBelow: 9,
    rules: [
      { priceMin: 0, priceMax: 79.99, commissionRate: 20, fixedFee: 7.5 },
      { priceMin: 80, priceMax: 99.99, commissionRate: 14, fixedFee: 19 },
      { priceMin: 100, priceMax: 199.99, commissionRate: 14, fixedFee: 23 },
      { priceMin: 200, priceMax: null, commissionRate: 14, fixedFee: 29 },
    ],
  },
  {
    id: "tiktok-shop-2026-padrao",
    platformHint: "TikTok Shop",
    shortLabel: "TikTok Shop (Padrão)",
    name: "TikTok Shop Brasil — Comissão Padrão",
    slug: "tiktok-shop-2026-padrao",
    description:
      "Comissão padrão TikTok Shop Brasil por faixa de preço: 10% + R$ 4,00 até R$ 49,99 e 6% + R$ 6,00 a partir de R$ 50,00.",
    sellerType: "geral",
    extraPercentRate: 0,
    extraPercentMaxCap: null,
    fixedFeeHalfPriceBelow: null,
    rules: [
      { priceMin: 0, priceMax: 49.99, commissionRate: 10, fixedFee: 4 },
      { priceMin: 50, priceMax: null, commissionRate: 6, fixedFee: 6 },
    ],
  },
  {
    id: "tiktok-shop-2026-programa-frete",
    platformHint: "TikTok Shop",
    shortLabel: "TikTok + Programa Frete (6%)",
    name: "TikTok Shop Brasil — Com Programa de Frete (+6% teto R$ 50)",
    slug: "tiktok-shop-2026-programa-frete",
    description:
      "Comissão padrão TikTok Shop Brasil somada à taxa de 6% do Programa de Taxas de Envio (limitada a R$ 50,00 por item).",
    sellerType: "geral",
    extraPercentRate: 6,
    extraPercentMaxCap: 50,
    fixedFeeHalfPriceBelow: null,
    rules: [
      { priceMin: 0, priceMax: 49.99, commissionRate: 10, fixedFee: 4 },
      { priceMin: 50, priceMax: null, commissionRate: 6, fixedFee: 6 },
    ],
  },
];

export function getFeePresetById(
  id: string
): FeeTablePresetDefinition | undefined {
  return FEE_TABLE_PRESETS.find((preset) => preset.id === id);
}

export function toFeeTableCalculationInput(
  preset: FeeTablePresetDefinition
): FeeTableCalculationInput {
  return {
    meta: {
      name: preset.name,
      sellerType: preset.sellerType,
      extraPercentRate: preset.extraPercentRate,
      extraPercentMaxCap: preset.extraPercentMaxCap,
      fixedFeeHalfPriceBelow: preset.fixedFeeHalfPriceBelow,
    },
    rules: preset.rules,
  };
}
