export type ProductCostSource = "base" | "negotiation" | "kit_components";

export interface NegotiationRuleInput {
  purchasePrice: number;
  active: boolean;
  validFrom: Date | null;
  validUntil: Date | null;
}

export interface KitComponentCostInput {
  quantity: number;
  componentCostPrice: number;
  componentNegotiations?: readonly NegotiationRuleInput[];
}

export interface ResolveProductCostInput {
  costPrice: number;
  isKit: boolean;
  specialNegotiations?: readonly NegotiationRuleInput[];
  kitItems?: readonly KitComponentCostInput[];
}

export interface ResolvedProductCost {
  costPrice: number;
  effectiveCostPrice: number;
  activeNegotiationPrice: number | null;
  costSource: ProductCostSource;
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Verifica se uma negociação especial está ativa e dentro do período de vigência.
 */
export function isNegotiationApplicable(
  neg: Pick<NegotiationRuleInput, "active" | "validFrom" | "validUntil">,
  referenceDate = new Date()
): boolean {
  if (!neg.active) return false;

  const todayKey = toUtcDateKey(referenceDate);
  if (neg.validFrom && todayKey < toUtcDateKey(neg.validFrom)) {
    return false;
  }
  if (neg.validUntil && todayKey > toUtcDateKey(neg.validUntil)) {
    return false;
  }

  return true;
}

/**
 * Resolve o custo efetivo aplicado a um produto (simples ou kit):
 * 1. Negociação especial ativa/vigente diretamente no produto -> aplica o preço negociado.
 * 2. Se for kit sem negociação direta, mas algum componente possuir negociação vigente ->
 *    aplica a soma dos custos efetivos dos componentes.
 * 3. Caso contrário -> aplica o preço de custo base cadastrado no produto.
 */
export function resolveProductCost(
  input: ResolveProductCostInput,
  referenceDate = new Date()
): ResolvedProductCost {
  const baseCost = Number((Number(input.costPrice) || 0).toFixed(2));
  const applicableDirect = (input.specialNegotiations ?? []).find((neg) =>
    isNegotiationApplicable(neg, referenceDate)
  );

  if (applicableDirect) {
    const negotiatedPrice = Number(applicableDirect.purchasePrice.toFixed(2));
    return {
      costPrice: baseCost,
      effectiveCostPrice: negotiatedPrice,
      activeNegotiationPrice: negotiatedPrice,
      costSource: "negotiation",
    };
  }

  if (input.isKit && input.kitItems && input.kitItems.length > 0) {
    let anyComponentHasNegotiation = false;
    let totalFromComponents = 0;

    for (const item of input.kitItems) {
      const compNeg = (item.componentNegotiations ?? []).find((neg) =>
        isNegotiationApplicable(neg, referenceDate)
      );
      if (compNeg) {
        anyComponentHasNegotiation = true;
      }
      const unitCost = compNeg ? compNeg.purchasePrice : item.componentCostPrice;
      totalFromComponents += unitCost * item.quantity;
    }

    if (anyComponentHasNegotiation) {
      return {
        costPrice: baseCost,
        effectiveCostPrice: Number(totalFromComponents.toFixed(2)),
        activeNegotiationPrice: null,
        costSource: "kit_components",
      };
    }
  }

  return {
    costPrice: baseCost,
    effectiveCostPrice: baseCost,
    activeNegotiationPrice: null,
    costSource: "base",
  };
}
