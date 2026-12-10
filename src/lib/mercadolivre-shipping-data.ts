export interface WeightRangeTuple {
  minKg: number;
  maxKg: number | null;
}

export interface PriceRangeTuple {
  min: number;
  max: number | null;
}

export interface SeedShippingRuleInput {
  weightMinKg: number;
  weightMaxKg: number | null;
  priceMin: number;
  priceMax: number | null;
  cost: number;
}

export interface SeedShippingTableInput {
  name: string;
  slug: string;
  description: string;
  reputationLevel: string;
  shippingType: string;
  capHalfPriceBelow: number | null;
  minCost: number | null;
  freeShippingMandatoryFrom: number | null;
  active: boolean;
  rules: SeedShippingRuleInput[];
}

export const ML_WEIGHT_RANGES: readonly WeightRangeTuple[] = [
  { minKg: 0, maxKg: 0.3 },
  { minKg: 0.3, maxKg: 0.5 },
  { minKg: 0.5, maxKg: 1 },
  { minKg: 1, maxKg: 1.5 },
  { minKg: 1.5, maxKg: 2 },
  { minKg: 2, maxKg: 3 },
  { minKg: 3, maxKg: 4 },
  { minKg: 4, maxKg: 5 },
  { minKg: 5, maxKg: 6 },
  { minKg: 6, maxKg: 7 },
  { minKg: 7, maxKg: 8 },
  { minKg: 8, maxKg: 9 },
  { minKg: 9, maxKg: 10 },
  { minKg: 10, maxKg: 11 },
  { minKg: 11, maxKg: 13 },
  { minKg: 13, maxKg: 15 },
  { minKg: 15, maxKg: 17 },
  { minKg: 17, maxKg: 20 },
  { minKg: 20, maxKg: 25 },
  { minKg: 25, maxKg: 30 },
  { minKg: 30, maxKg: 40 },
  { minKg: 40, maxKg: 50 },
  { minKg: 50, maxKg: 60 },
  { minKg: 60, maxKg: 70 },
  { minKg: 70, maxKg: 80 },
  { minKg: 80, maxKg: 90 },
  { minKg: 90, maxKg: 100 },
  { minKg: 100, maxKg: 125 },
  { minKg: 125, maxKg: 150 },
  { minKg: 150, maxKg: null },
];

export const ML_STANDARD_PRICE_RANGES: readonly PriceRangeTuple[] = [
  { min: 0, max: 18.99 },
  { min: 19, max: 48.99 },
  { min: 49, max: 78.99 },
  { min: 79, max: 99.99 },
  { min: 100, max: 119.99 },
  { min: 120, max: 149.99 },
  { min: 150, max: 199.99 },
  { min: 200, max: null },
];

/**
 * Matriz oficial de custos de envio do Mercado Livre (ajuda/40538)
 * Produtos novos — MercadoLíder, reputação verde ou sem reputação.
 * 30 faixas de peso × 8 faixas de preço.
 */
export const ML_STANDARD_COSTS_MATRIX: readonly (readonly number[])[] = [
  [5.65, 6.85, 8.15, 12.95, 14.95, 16.95, 19.05, 21.65], // Até 0,3 kg
  [5.95, 6.95, 8.25, 13.85, 16.15, 18.15, 20.45, 23.25], // 0,3 a 0,5 kg
  [6.05, 7.15, 8.45, 14.45, 16.85, 19.05, 21.35, 24.45], // 0,5 a 1 kg
  [6.15, 7.35, 8.65, 14.75, 17.15, 19.45, 21.75, 25.45], // 1 a 1,5 kg
  [6.25, 7.45, 8.75, 15.05, 17.65, 19.85, 22.25, 25.55], // 1,5 a 2 kg
  [6.35, 8.65, 9.15, 16.45, 19.15, 21.65, 24.35, 27.05], // 2 a 3 kg
  [6.45, 8.75, 9.75, 17.85, 20.75, 23.35, 26.35, 29.25], // 3 a 4 kg
  [6.55, 8.85, 10.25, 19.75, 22.85, 26.05, 29.25, 32.45], // 4 a 5 kg
  [6.65, 8.95, 10.35, 25.95, 29.15, 33.35, 36.45, 40.85], // 5 a 6 kg
  [6.75, 9.05, 10.45, 27.55, 31.65, 36.75, 40.85, 45.25], // 6 a 7 kg
  [6.85, 9.25, 10.55, 29.45, 34.35, 39.25, 44.15, 49.35], // 7 a 8 kg
  [6.95, 9.35, 10.65, 30.25, 35.25, 40.35, 45.35, 50.75], // 8 a 9 kg
  [7.05, 9.45, 10.85, 38.25, 45.05, 51.95, 58.75, 65.85], // 9 a 10 kg
  [7.05, 9.65, 11.05, 41.65, 48.55, 55.45, 62.35, 69.35], // 10 a 11 kg
  [7.15, 10.05, 11.45, 42.55, 49.75, 56.85, 63.85, 70.95], // 11 a 13 kg
  [7.25, 10.25, 11.65, 45.55, 52.95, 60.55, 68.15, 75.65], // 13 a 15 kg
  [7.35, 10.45, 11.85, 48.95, 56.55, 64.05, 71.35, 79.35], // 15 a 17 kg
  [7.45, 10.65, 12.05, 55.15, 64.35, 73.55, 82.75, 91.95], // 17 a 20 kg
  [7.65, 11.05, 12.25, 64.55, 75.75, 85.45, 96.25, 106.85], // 20 a 25 kg
  [7.75, 11.25, 12.45, 66.45, 76.05, 86.25, 97.15, 107.85], // 25 a 30 kg
  [7.85, 11.45, 12.65, 68.35, 79.65, 89.75, 100.05, 107.95], // 30 a 40 kg
  [7.95, 11.65, 12.85, 70.95, 81.85, 92.85, 103.45, 111.65], // 40 a 50 kg
  [8.05, 11.85, 13.05, 75.55, 87.25, 99.05, 110.25, 119.05], // 50 a 60 kg
  [8.15, 12.05, 13.25, 80.95, 93.75, 105.95, 118.05, 127.45], // 60 a 70 kg
  [8.25, 12.25, 13.45, 84.65, 97.95, 110.75, 123.35, 133.15], // 70 a 80 kg
  [8.35, 12.45, 13.65, 94.05, 108.35, 122.95, 136.95, 147.85], // 80 a 90 kg
  [8.45, 12.65, 13.85, 107.45, 124.85, 140.45, 156.45, 168.85], // 90 a 100 kg
  [8.55, 12.85, 14.05, 120.15, 138.95, 156.95, 174.85, 188.85], // 100 a 125 kg
  [8.65, 12.85, 14.25, 127.45, 147.05, 166.55, 185.55, 200.35], // 125 a 150 kg
  [8.75, 12.85, 14.45, 167.05, 193.35, 218.45, 243.45, 262.85], // Mais de 150 kg
];

/**
 * Seção #produtos-novos-gratis (ajuda/40538):
 * Custos por oferecer frete grátis rápido opcional para produtos abaixo de R$ 79 (R$ 0 a R$ 78,99).
 */
export const ML_OPTIONAL_FREE_SHIPPING_COSTS: readonly number[] =
  ML_STANDARD_COSTS_MATRIX.map((row) => row[3]);

export function buildMercadoLivreSeedTables(): SeedShippingTableInput[] {
  const standardRules: SeedShippingRuleInput[] = [];

  ML_WEIGHT_RANGES.forEach((weightRange, wIndex) => {
    const rowCosts = ML_STANDARD_COSTS_MATRIX[wIndex];
    ML_STANDARD_PRICE_RANGES.forEach((priceRange, pIndex) => {
      standardRules.push({
        weightMinKg: weightRange.minKg,
        weightMaxKg: weightRange.maxKg,
        priceMin: priceRange.min,
        priceMax: priceRange.max,
        cost: rowCosts[pIndex],
      });
    });
  });

  const optionalFreeShippingRules: SeedShippingRuleInput[] =
    ML_WEIGHT_RANGES.map((weightRange, wIndex) => ({
      weightMinKg: weightRange.minKg,
      weightMaxKg: weightRange.maxKg,
      priceMin: 0,
      priceMax: 78.99,
      cost: ML_OPTIONAL_FREE_SHIPPING_COSTS[wIndex],
    }));

  return [
    {
      name: "Produtos Novos — Reputação Verde / MercadoLíder (Padrão)",
      slug: "produtos-novos-padrao",
      description:
        "Tabela oficial Mercado Livre (ajuda/40538) para Envios Full, Coleta e Agências com desconto de reputação verde/MercadoLíder ou sem reputação. Frete grátis obrigatório a partir de R$ 79,00.",
      reputationLevel: "Reputação Verde / MercadoLíder / Sem reputação",
      shippingType: "padrao",
      capHalfPriceBelow: 19.0,
      minCost: null,
      freeShippingMandatoryFrom: 79.0,
      active: true,
      rules: standardRules,
    },
    {
      name: "Produtos Novos — Frete Grátis Rápido Opcional (< R$ 79)",
      slug: "produtos-novos-frete-gratis-opcional",
      description:
        "Tarifas oficiais (#produtos-novos-gratis) aplicadas quando o vendedor opta por oferecer frete grátis rápido em produtos abaixo de R$ 79,00. Não existem valores abaixo de R$ 12,95.",
      reputationLevel: "Reputação Verde / MercadoLíder / Sem reputação",
      shippingType: "frete_gratis_opcional",
      capHalfPriceBelow: null,
      minCost: 12.95,
      freeShippingMandatoryFrom: 79.0,
      active: true,
      rules: optionalFreeShippingRules,
    },
  ];
}
