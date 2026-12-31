import { z } from "zod";

/**
 * Converte um texto em slug URL-safe.
 */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Calcula peso cubado padrão em kg: (largura * comprimento * altura) / divisor.
 */
export function calculateVolumetricWeight(
  width?: number | null,
  length?: number | null,
  height?: number | null,
  divisor = 6000
): number {
  const w = Number(width);
  const l = Number(length);
  const h = Number(height);
  const safeDivisor =
    Number.isFinite(divisor) && divisor > 0 ? divisor : 6000;
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(l) ||
    !Number.isFinite(h) ||
    w <= 0 ||
    l <= 0 ||
    h <= 0
  ) {
    return 0;
  }
  return Number(((w * l * h) / safeDivisor).toFixed(3));
}

export const loginSchema = z.object({
  email: z
    .string({ error: "Informe o e-mail." })
    .trim()
    .min(1, "Informe o e-mail.")
    .email("Informe um e-mail válido.")
    .transform((v) => v.toLowerCase()),
  password: z
    .string({ error: "Informe a senha." })
    .min(1, "Informe a senha."),
});

const positiveNumber = (label: string) =>
  z.coerce
    .number({ error: `${label} deve ser um número válido.` })
    .finite(`${label} deve ser um número válido.`)
    .positive(`${label} deve ser maior que zero.`);

const nonNegativeNumber = (label: string) =>
  z.coerce
    .number({ error: `${label} deve ser um número válido.` })
    .finite(`${label} deve ser um número válido.`)
    .min(0, `${label} não pode ser negativo.`);

const nullablePositiveNumber = (label: string) =>
  z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    positiveNumber(label).nullable()
  );

export const kitItemInputSchema = z.object({
  componentProductId: z.coerce
    .number({ error: "Selecione um produto componente." })
    .int("Produto componente inválido.")
    .positive("Produto componente inválido."),
  quantity: z.coerce
    .number({ error: "Quantidade deve ser um número inteiro." })
    .int("Quantidade deve ser um número inteiro.")
    .min(1, "A quantidade mínima por componente é 1.")
    .max(9999, "Quantidade máxima por componente é 9999."),
});

const eanOptionalField = z.preprocess(
  (val) => (val === null || val === undefined ? null : val),
  z
    .string({ error: "EAN inválido." })
    .trim()
    .max(32, "EAN deve ter no máximo 32 caracteres.")
    .regex(
      /^[0-9A-Za-z-]*$/,
      "EAN deve conter apenas dígitos, letras ou hífen."
    )
    .transform((v) => (v.length > 0 ? v : null))
    .nullable()
);

const optionalShortText = (label: string, max = 80) =>
  z.preprocess(
    (val) => (val === null || val === undefined ? null : val),
    z
      .string({ error: `${label} inválido.` })
      .trim()
      .max(max, `${label} deve ter no máximo ${max} caracteres.`)
      .transform((v) => (v.length > 0 ? v : null))
      .nullable()
  );

const nullableMarginPercent = (label: string) =>
  z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.coerce
      .number({ error: `${label} deve ser um número válido.` })
      .finite(`${label} deve ser um número válido.`)
      .min(-100, `${label} não pode ser menor que -100%.`)
      .max(100, `${label} não pode ser maior que 100%.`)
      .nullable()
  );

const productBaseShape = {
  sku: z
    .string({ error: "SKU é obrigatório." })
    .trim()
    .min(1, "SKU é obrigatório.")
    .max(64, "SKU deve ter no máximo 64 caracteres."),
  ean: eanOptionalField.optional(),
  name: z
    .string({ error: "Nome do produto é obrigatório." })
    .trim()
    .min(2, "Nome do produto deve ter pelo menos 2 caracteres.")
    .max(160, "Nome do produto deve ter no máximo 160 caracteres."),
  brand: optionalShortText("Marca", 80).optional(),
  category: optionalShortText("Categoria", 80).optional(),
  supplier: optionalShortText("Fornecedor", 120).optional(),
  weight: positiveNumber("Peso (kg)"),
  width: nullablePositiveNumber("Largura (cm)").optional(),
  length: nullablePositiveNumber("Comprimento (cm)").optional(),
  height: nullablePositiveNumber("Altura (cm)").optional(),
  costPrice: nonNegativeNumber("Preço de custo (R$)").default(0),
  competitorPrice: nullablePositiveNumber("Preço do concorrente (R$)").optional(),
  minMarginPercent: nullableMarginPercent("Margem mínima (%)").optional(),
  isKit: z.boolean().default(false),
  kitItems: z.array(kitItemInputSchema).default([]),
};

export const productSchema = z
  .object(productBaseShape)
  .superRefine((data, ctx) => {
    if (data.isKit) {
      if (data.kitItems.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["kitItems"],
          message: "Adicione pelo menos um produto componente ao kit.",
        });
      }
      const seen = new Set<number>();
      for (const item of data.kitItems) {
        if (seen.has(item.componentProductId)) {
          ctx.addIssue({
            code: "custom",
            path: ["kitItems"],
            message:
              "Não repita o mesmo produto na composição do kit; ajuste a quantidade.",
          });
          break;
        }
        seen.add(item.componentProductId);
      }
    }
  });

export const productUpdateSchema = z
  .object({
    sku: productBaseShape.sku.optional(),
    ean: productBaseShape.ean,
    name: productBaseShape.name.optional(),
    brand: productBaseShape.brand,
    category: productBaseShape.category,
    supplier: productBaseShape.supplier,
    weight: productBaseShape.weight.optional(),
    width: productBaseShape.width.optional(),
    length: productBaseShape.length.optional(),
    height: productBaseShape.height.optional(),
    costPrice: productBaseShape.costPrice.optional(),
    competitorPrice: productBaseShape.competitorPrice,
    minMarginPercent: productBaseShape.minMarginPercent,
    isKit: z.boolean().optional(),
    kitItems: z.array(kitItemInputSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  })
  .superRefine((data, ctx) => {
    if (data.kitItems) {
      if (data.isKit === true && data.kitItems.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["kitItems"],
          message: "Adicione pelo menos um produto componente ao kit.",
        });
      }
      const seen = new Set<number>();
      for (const item of data.kitItems) {
        if (seen.has(item.componentProductId)) {
          ctx.addIssue({
            code: "custom",
            path: ["kitItems"],
            message:
              "Não repita o mesmo produto na composição do kit; ajuste a quantidade.",
          });
          break;
        }
        seen.add(item.componentProductId);
      }
    }
  });

export const optionalLogoDataUrlSchema = z
  .string()
  .trim()
  .max(750_000, "A logomarca excede o tamanho máximo suportado (500 KB).")
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    return val && val.length > 0 ? val : null;
  })
  .refine(
    (val) =>
      val === undefined ||
      val === null ||
      /^data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);base64,[A-Za-z0-9+/=]+$/.test(
        val
      ),
    {
      message:
        "Formato de imagem inválido para a logomarca. Envie PNG, JPG, WebP, GIF ou SVG.",
    }
  );

export const platformSchema = z.object({
  name: z
    .string({ error: "Nome da plataforma é obrigatório." })
    .trim()
    .min(2, "Nome da plataforma deve ter pelo menos 2 caracteres.")
    .max(80, "Nome da plataforma deve ter no máximo 80 caracteres."),
  slug: z
    .string()
    .trim()
    .max(80, "Slug deve ter no máximo 80 caracteres.")
    .optional()
    .transform((val) => (val ? slugify(val) : undefined)),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Cor deve estar no formato hexadecimal (#RRGGBB).")
    .default("#4f46e5"),
  logoDataUrl: optionalLogoDataUrlSchema.default(null),
  commissionRate: z.coerce
    .number({ error: "Comissão deve ser um número válido." })
    .finite("Comissão deve ser um número válido.")
    .min(0, "Comissão não pode ser negativa.")
    .max(100, "Comissão não pode ultrapassar 100%.")
    .default(0),
  fixedFee: z.coerce
    .number({ error: "Taxa fixa deve ser um número válido." })
    .finite("Taxa fixa deve ser um número válido.")
    .min(0, "Taxa fixa não pode ser negativa.")
    .default(0),
  notes: z
    .string()
    .trim()
    .max(500, "Observações devem ter no máximo 500 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  active: z.boolean().default(true),
});

export const platformUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nome da plataforma deve ter pelo menos 2 caracteres.")
    .max(80, "Nome da plataforma deve ter no máximo 80 caracteres.")
    .optional(),
  slug: z
    .string()
    .trim()
    .max(80, "Slug deve ter no máximo 80 caracteres.")
    .optional()
    .transform((val) => (val ? slugify(val) : undefined)),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Cor deve estar no formato hexadecimal (#RRGGBB).")
    .optional(),
  logoDataUrl: optionalLogoDataUrlSchema,
  commissionRate: z.coerce
    .number({ error: "Comissão deve ser um número válido." })
    .finite("Comissão deve ser um número válido.")
    .min(0, "Comissão não pode ser negativa.")
    .max(100, "Comissão não pode ultrapassar 100%.")
    .optional(),
  fixedFee: z.coerce
    .number({ error: "Taxa fixa deve ser um número válido." })
    .finite("Taxa fixa deve ser um número válido.")
    .min(0, "Taxa fixa não pode ser negativa.")
    .optional(),
  notes: z
    .string()
    .trim()
    .max(500, "Observações devem ter no máximo 500 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  active: z.boolean().optional(),
});

export const userCreateSchema = z.object({
  name: z
    .string({ error: "Nome é obrigatório." })
    .trim()
    .min(2, "Nome deve ter pelo menos 2 caracteres.")
    .max(120, "Nome deve ter no máximo 120 caracteres."),
  email: z
    .string({ error: "E-mail é obrigatório." })
    .trim()
    .email("Informe um e-mail válido.")
    .transform((v) => v.toLowerCase()),
  password: z
    .string({ error: "Senha é obrigatória." })
    .min(8, "A senha deve ter pelo menos 8 caracteres.")
    .max(128, "A senha deve ter no máximo 128 caracteres."),
  roleId: z
    .string({ error: "Perfil é obrigatório." })
    .trim()
    .min(1, "Selecione um perfil de acesso."),
  active: z.boolean().default(true),
});

export const userUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nome deve ter pelo menos 2 caracteres.")
    .max(120, "Nome deve ter no máximo 120 caracteres.")
    .optional(),
  email: z
    .string()
    .trim()
    .email("Informe um e-mail válido.")
    .transform((v) => v.toLowerCase())
    .optional(),
  password: z
    .string()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .refine((v) => v === undefined || v.length >= 8, {
      message: "A nova senha deve ter pelo menos 8 caracteres.",
    }),
  roleId: z.string().trim().min(1, "Selecione um perfil de acesso.").optional(),
  active: z.boolean().optional(),
});

export const roleSchema = z.object({
  name: z
    .string({ error: "Nome do perfil é obrigatório." })
    .trim()
    .min(2, "Nome do perfil deve ter pelo menos 2 caracteres.")
    .max(80, "Nome do perfil deve ter no máximo 80 caracteres."),
  slug: z
    .string()
    .trim()
    .max(80, "Slug deve ter no máximo 80 caracteres.")
    .optional()
    .transform((val) => (val ? slugify(val) : undefined)),
  description: z
    .string()
    .trim()
    .max(255, "Descrição deve ter no máximo 255 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  permissionCodes: z.array(z.string().trim()).default([]),
});

const nullableNonNegative = (label: string) =>
  z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.coerce
      .number({ error: `${label} deve ser um número válido.` })
      .finite(`${label} deve ser um número válido.`)
      .min(0, `${label} não pode ser negativo.`)
      .nullable()
  );

export const shippingTableCreateSchema = z.object({
  name: z
    .string({ error: "Nome da tabela é obrigatório." })
    .trim()
    .min(2, "Nome da tabela deve ter pelo menos 2 caracteres.")
    .max(120, "Nome da tabela deve ter no máximo 120 caracteres."),
  slug: z
    .string()
    .trim()
    .max(120, "Slug deve ter no máximo 120 caracteres.")
    .optional()
    .transform((val) => (val ? slugify(val) : undefined)),
  description: z
    .string()
    .trim()
    .max(500, "Descrição deve ter no máximo 500 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  reputationLevel: z
    .string()
    .trim()
    .max(120, "Nível de reputação deve ter no máximo 120 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  shippingType: z
    .string()
    .trim()
    .min(1, "Tipo de frete é obrigatório.")
    .max(60)
    .default("padrao"),
  capHalfPriceBelow: nullableNonNegative("Teto de 50% abaixo de (R$)").default(
    null
  ),
  minCost: nullableNonNegative("Frete mínimo (R$)").default(null),
  freeShippingMandatoryFrom: nullableNonNegative(
    "Frete grátis obrigatório a partir de (R$)"
  ).default(null),
  volumetricMode: z.enum(["global", "enabled", "disabled"]).default("global"),
  volumetricDivisor: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.coerce
      .number({ error: "Divisor de cubagem inválido." })
      .int("Divisor de cubagem deve ser um número inteiro.")
      .min(100, "Divisor de cubagem deve ser de no mínimo 100.")
      .max(100000, "Divisor de cubagem deve ser no máximo 100.000.")
      .nullable()
  ).default(null),
  active: z.boolean().default(true),
});

export const shippingTableUpdateSchema = shippingTableCreateSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  });

export const shippingTableCopySchema = z.object({
  sourceTableId: z.coerce
    .number({ error: "Selecione a tabela de frete de origem." })
    .int("Tabela de frete de origem inválida.")
    .positive("Tabela de frete de origem inválida."),
  name: z
    .string()
    .trim()
    .min(2, "Nome da tabela deve ter pelo menos 2 caracteres.")
    .max(120, "Nome da tabela deve ter no máximo 120 caracteres.")
    .optional(),
  active: z.boolean().default(true),
});

export const feeTableCreateSchema = z.object({
  name: z
    .string({ error: "Nome da tabela de taxas é obrigatório." })
    .trim()
    .min(2, "Nome da tabela deve ter pelo menos 2 caracteres.")
    .max(120, "Nome da tabela deve ter no máximo 120 caracteres."),
  slug: z
    .string()
    .trim()
    .max(120, "Slug deve ter no máximo 120 caracteres.")
    .optional()
    .transform((val) => (val ? slugify(val) : undefined)),
  description: z
    .string()
    .trim()
    .max(500, "Descrição deve ter no máximo 500 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sellerType: z.enum(["geral", "cnpj", "cpf"]).default("geral"),
  extraPercentRate: nonNegativeNumber("Taxa adicional (%)")
    .max(100, "Taxa adicional (%) deve estar entre 0% e 100%.")
    .default(0),
  extraPercentMaxCap: nullableNonNegative("Teto da taxa adicional (R$)").default(
    null
  ),
  fixedFeeHalfPriceBelow: nullableNonNegative(
    "Taxa fixa de 50% abaixo de (R$)"
  ).default(null),
  active: z.boolean().default(true),
});

export const feeTableUpdateSchema = feeTableCreateSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  });

export const feeRuleSchema = z
  .object({
    priceMin: nonNegativeNumber("Preço mínimo (R$)"),
    priceMax: nullableNonNegative("Preço máximo (R$)").default(null),
    commissionRate: nonNegativeNumber("Comissão (%)").max(
      100,
      "Comissão deve estar entre 0% e 100%."
    ),
    fixedFee: nonNegativeNumber("Taxa fixa (R$)").default(0),
  })
  .refine(
    (data) => data.priceMax === null || data.priceMax >= data.priceMin,
    {
      message: "O preço máximo deve ser maior ou igual ao preço mínimo.",
      path: ["priceMax"],
    }
  );

export const feeRuleUpdateSchema = z
  .object({
    priceMin: nonNegativeNumber("Preço mínimo (R$)").optional(),
    priceMax: nullableNonNegative("Preço máximo (R$)").optional(),
    commissionRate: nonNegativeNumber("Comissão (%)")
      .max(100, "Comissão deve estar entre 0% e 100%.")
      .optional(),
    fixedFee: nonNegativeNumber("Taxa fixa (R$)").optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  })
  .refine(
    (data) =>
      data.priceMin === undefined ||
      data.priceMax === undefined ||
      data.priceMax === null ||
      data.priceMax >= data.priceMin,
    {
      message: "O preço máximo deve ser maior ou igual ao preço mínimo.",
      path: ["priceMax"],
    }
  );

export const feeTablePresetSchema = z.object({
  presetId: z.enum([
    "shopee-2026-cnpj",
    "shopee-2026-cpf-alto-volume",
    "tiktok-shop-2026-padrao",
    "tiktok-shop-2026-programa-frete",
  ]),
});

export const shippingRuleSchema = z
  .object({
    weightMinKg: nonNegativeNumber("Peso mínimo (kg)"),
    weightMaxKg: nullableNonNegative("Peso máximo (kg)"),
    priceMin: nonNegativeNumber("Preço mínimo (R$)"),
    priceMax: nullableNonNegative("Preço máximo (R$)"),
    cost: nonNegativeNumber("Custo de frete (R$)"),
  })
  .refine(
    (data) => data.weightMaxKg === null || data.weightMaxKg > data.weightMinKg,
    {
      message: "O peso máximo deve ser maior que o peso mínimo.",
      path: ["weightMaxKg"],
    }
  )
  .refine(
    (data) => data.priceMax === null || data.priceMax >= data.priceMin,
    {
      message: "O preço máximo deve ser maior ou igual ao preço mínimo.",
      path: ["priceMax"],
    }
  );

export const shippingRuleUpdateSchema = z
  .object({
    weightMinKg: nonNegativeNumber("Peso mínimo (kg)").optional(),
    weightMaxKg: nullableNonNegative("Peso máximo (kg)").optional(),
    priceMin: nonNegativeNumber("Preço mínimo (R$)").optional(),
    priceMax: nullableNonNegative("Preço máximo (R$)").optional(),
    cost: nonNegativeNumber("Custo de frete (R$)").optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  });

const nullableDateString = z.preprocess(
  (val) => (val === "" || val === undefined || val === null ? null : val),
  z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Data inválida.",
    })
    .transform((v) => new Date(v))
    .nullable()
);

export const specialNegotiationCreateSchema = z
  .object({
    productId: z.coerce
      .number({ error: "Selecione um produto." })
      .int("Produto inválido.")
      .positive("Selecione um produto válido."),
    purchasePrice: positiveNumber("Preço de compra (R$)"),
    supplier: z
      .string()
      .trim()
      .max(120, "Fornecedor deve ter no máximo 120 caracteres.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    notes: z
      .string()
      .trim()
      .max(500, "Observações devem ter no máximo 500 caracteres.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    validFrom: nullableDateString.default(null),
    validUntil: nullableDateString.default(null),
    active: z.boolean().default(true),
    deactivatePrevious: z.boolean().default(true),
  })
  .refine(
    (data) =>
      !data.validFrom ||
      !data.validUntil ||
      data.validUntil >= data.validFrom,
    {
      message: "A data final deve ser igual ou posterior à data inicial.",
      path: ["validUntil"],
    }
  );

export const specialNegotiationUpdateSchema = z
  .object({
    purchasePrice: positiveNumber("Preço de compra (R$)").optional(),
    supplier: z
      .string()
      .trim()
      .max(120, "Fornecedor deve ter no máximo 120 caracteres.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    notes: z
      .string()
      .trim()
      .max(500, "Observações devem ter no máximo 500 caracteres.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    validFrom: nullableDateString.optional(),
    validUntil: nullableDateString.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  });

export const pricingSaveBatchSchema = z.object({
  platformId: z.coerce
    .number({ error: "Selecione uma plataforma." })
    .int()
    .positive("Plataforma inválida."),
  shippingTableId: z
    .preprocess(
      (val) => (val === "" || val === undefined || val === null ? null : val),
      z.coerce.number().int().positive().nullable()
    )
    .optional(),
  feeTableId: z
    .preprocess(
      (val) => (val === "" || val === undefined || val === null ? null : val),
      z.coerce.number().int().positive().nullable()
    )
    .optional(),
  items: z.array(
    z.object({
      productId: z.coerce.number().int().positive(),
      salePrice: nonNegativeNumber("Valor de venda (R$)"),
      customFreight: nullableNonNegative("Frete manual (R$)").optional(),
      offerOptionalFreeShipping: z.boolean().default(false),
    })
  ),
});

export const pricingTableSaveSchema = z.object({
  name: z
    .string({ error: "Informe o nome da tabela de precificação." })
    .trim()
    .min(2, "O nome da tabela deve ter pelo menos 2 caracteres.")
    .max(120, "O nome da tabela deve ter no máximo 120 caracteres."),
  description: z
    .string()
    .trim()
    .max(500, "A observação deve ter no máximo 500 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  platformId: z.coerce
    .number({ error: "Selecione uma plataforma." })
    .int()
    .positive("Plataforma inválida."),
  shippingTableId: z
    .preprocess(
      (val) => (val === "" || val === undefined || val === null ? null : val),
      z.coerce.number().int().positive().nullable()
    )
    .optional(),
  feeTableId: z
    .preprocess(
      (val) => (val === "" || val === undefined || val === null ? null : val),
      z.coerce.number().int().positive().nullable()
    )
    .optional(),
  tableTypeId: z
    .preprocess(
      (val) => (val === "" || val === undefined || val === null ? null : val),
      z.coerce.number().int().positive().nullable()
    )
    .optional(),
  pricingTypeId: z
    .preprocess(
      (val) => (val === "" || val === undefined || val === null ? null : val),
      z.coerce.number().int().positive().nullable()
    )
    .optional(),
  commissionRate: nonNegativeNumber("Comissão (%)").max(
    100,
    "Comissão deve estar entre 0% e 100%."
  ),
  fixedFee: nonNegativeNumber("Taxa fixa (R$)"),
  taxRateOnCost: nonNegativeNumber("Imposto sobre custo (%)").max(
    100,
    "Imposto deve estar entre 0% e 100%."
  ),
  defaultFreight: nonNegativeNumber("Frete padrão (R$)"),
  pricingMode: z
    .enum(["margin", "markup_net", "markup_factor"])
    .default("margin"),
  targetMargin: z.coerce
    .number({ error: "Meta de precificação inválida." })
    .finite("Meta de precificação inválida.")
    .min(-100, "Meta não pode ser inferior a -100.")
    .max(9999.99, "Meta não pode ultrapassar 9999,99."),
  enableOtherAdditions: z.boolean().default(false),
  otherAdditionsType: z.enum(["fixed", "percent"]).default("fixed"),
  defaultOtherAdditions: nonNegativeNumber("Outros acréscimos").default(0),
  enableOtherDiscounts: z.boolean().default(false),
  otherDiscountsType: z.enum(["fixed", "percent"]).default("fixed"),
  defaultOtherDiscounts: nonNegativeNumber("Outros descontos").default(0),
  syncPlatformPrices: z.boolean().default(true),
  items: z.array(
    z.object({
      productId: z.coerce.number().int().positive(),
      salePrice: nonNegativeNumber("Valor de venda (R$)"),
      customFreight: nullableNonNegative("Frete manual (R$)").optional(),
      offerOptionalFreeShipping: z.boolean().default(false),
      otherAdditions: nullableNonNegative("Outros acréscimos").optional(),
      otherDiscounts: nullableNonNegative("Outros descontos").optional(),
    })
  ),
}).superRefine((data, ctx) => {
  if (data.pricingMode === "margin" && data.targetMargin >= 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetMargin"],
      message: "Margem alvo (%) deve ser menor que 100%.",
    });
  }
  if (data.pricingMode === "markup_factor" && data.targetMargin < 0.01) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetMargin"],
      message: "O multiplicador de markup deve ser maior que zero (ex.: 1,50).",
    });
  }
});

export const pricingCategoryCreateSchema = z.object({
  kind: z.enum(["table_type", "pricing_type"], {
    error: "Informe o tipo de cadastro (Tipo de Tabela ou Tipo de Precificação).",
  }),
  name: z
    .string({ error: "Informe o nome." })
    .trim()
    .min(2, "O nome deve ter pelo menos 2 caracteres.")
    .max(80, "O nome deve ter no máximo 80 caracteres."),
  active: z.boolean().default(true),
});

export const pricingCategoryUpdateSchema = z
  .object({
    kind: z.enum(["table_type", "pricing_type"], {
      error:
        "Informe o tipo de cadastro (Tipo de Tabela ou Tipo de Precificação).",
    }),
    name: z
      .string({ error: "Informe o nome." })
      .trim()
      .min(2, "O nome deve ter pelo menos 2 caracteres.")
      .max(80, "O nome deve ter no máximo 80 caracteres.")
      .optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => data.name !== undefined || data.active !== undefined, {
    message: "Informe ao menos o nome ou o status para atualização.",
  });

const hexColorSchema = (label: string) =>
  z
    .string({ error: `${label} é obrigatória.` })
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, `${label} deve estar no formato #RRGGBB.`)
    .transform((v) => v.toLowerCase());

export const companyBrandingSchema = z.object({
  companyName: z
    .string({ error: "Nome da empresa é obrigatório." })
    .trim()
    .min(2, "Nome da empresa deve ter pelo menos 2 caracteres.")
    .max(80, "Nome da empresa deve ter no máximo 80 caracteres."),
  companySubtitle: z
    .string()
    .trim()
    .max(100, "Subtítulo deve ter no máximo 100 caracteres.")
    .default("Plataformas & Catálogo"),
  headerTitle: z
    .string({ error: "Título do cabeçalho é obrigatório." })
    .trim()
    .min(2, "Título do cabeçalho deve ter pelo menos 2 caracteres.")
    .max(120, "Título do cabeçalho deve ter no máximo 120 caracteres."),
  logoDataUrl: optionalLogoDataUrlSchema.default(null),
  primaryColor: hexColorSchema("Cor principal"),
  sidebarBgColor: hexColorSchema("Cor de fundo do menu"),
  sidebarTextColor: hexColorSchema("Cor de texto do menu"),
  accentColor: hexColorSchema("Cor de destaque"),
  loginBgFrom: hexColorSchema("Cor inicial do login"),
  loginBgTo: hexColorSchema("Cor final do login"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: "Informe a senha atual." })
      .min(1, "Informe a senha atual."),
    newPassword: z
      .string({ error: "Informe a nova senha." })
      .min(6, "A nova senha deve ter pelo menos 6 caracteres.")
      .max(128, "A nova senha deve ter no máximo 128 caracteres."),
    confirmPassword: z
      .string({ error: "Confirme a nova senha." })
      .min(1, "Confirme a nova senha."),
    revokeOtherSessions: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "A confirmação da nova senha não confere.",
      });
    }
    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: "A nova senha deve ser diferente da senha atual.",
      });
    }
  });

export const systemParametersSchema = z.object({
  useVolumetricWeight: z.boolean(),
  volumetricDivisor: z.coerce
    .number({ error: "Divisor de cubagem inválido." })
    .int("Divisor de cubagem deve ser um número inteiro.")
    .min(100, "Divisor de cubagem mínimo é 100.")
    .max(100000, "Divisor de cubagem máximo é 100.000."),
  defaultPricingMode: z.enum(["margin", "markup_net", "markup_factor"]),
  defaultTaxRateOnCost: nonNegativeNumber("Imposto padrão sobre custo (%)").max(
    100,
    "Imposto padrão não pode ultrapassar 100%."
  ),
  defaultTargetMargin: z.coerce
    .number({ error: "Margem padrão (%) inválida." })
    .finite("Margem padrão (%) inválida.")
    .min(-100, "Margem padrão (%) inválida.")
    .max(99.99, "Margem padrão (%) deve ser menor que 100%."),
  defaultTargetMarkup: z.coerce
    .number({ error: "Markup líquido padrão (%) inválido." })
    .finite("Markup líquido padrão (%) inválido.")
    .min(-100, "Markup líquido padrão (%) não pode ser inferior a -100%.")
    .max(9999.99, "Markup líquido padrão (%) máximo é 9999,99%."),
  defaultTargetMarkupFactor: z.coerce
    .number({ error: "Multiplicador padrão inválido." })
    .finite("Multiplicador padrão inválido.")
    .min(0.01, "Multiplicador padrão mínimo é 0,01x.")
    .max(999.99, "Multiplicador padrão máximo é 999,99x."),
  priceRoundingMode: z.enum([
    "none",
    "end_90",
    "end_99",
    "step_010",
    "step_050",
    "ceil_int",
  ]),
  lowMarginThreshold: nonNegativeNumber("Limite de margem baixa (%)").max(
    100,
    "Limite de margem baixa (%) máximo é 100%."
  ),
  negotiationExpiryWarningDays: z.coerce
    .number({ error: "Dias de aviso inválido." })
    .int("Informe um número inteiro de dias.")
    .min(1, "Mínimo de 1 dia.")
    .max(180, "Máximo de 180 dias."),
  defaultPageSize: z.coerce
    .number({ error: "Tamanho de página inválido." })
    .int()
    .refine((v) => [15, 25, 50, 100].includes(v), {
      message: "Escolha 15, 25, 50 ou 100 itens por página.",
    }),
  enableInventoryManagement: z.boolean().default(true),
  aiModel: z
    .string()
    .trim()
    .min(2, "Selecione um modelo de IA.")
    .max(120)
    .default("google/gemini-2.5-flash"),
  mlAutoSyncStock: z.boolean().default(false),
  taxBaseMode: z.enum(["cost", "sale"]).default("cost"),
  freeShippingMandatoryThreshold: nonNegativeNumber(
    "Limiar de frete grátis obrigatório (R$)"
  )
    .max(100000, "Limiar de frete grátis máximo é R$ 100.000,00.")
    .default(79),
  freeShippingMinCost: nonNegativeNumber("Tarifa mínima de frete grátis (R$)")
    .max(10000, "Tarifa mínima de frete grátis máxima é R$ 10.000,00.")
    .default(12.95),
  defaultPackagingCost: nonNegativeNumber("Custo padrão de embalagem (R$)")
    .max(10000, "Custo de embalagem máximo é R$ 10.000,00.")
    .default(0),
  blockNegativeMargin: z.boolean().default(false),
  allowNegativeStock: z.boolean().default(false),
  defaultMinStock: z.coerce
    .number({ error: "Estoque mínimo padrão inválido." })
    .int("Estoque mínimo padrão deve ser inteiro.")
    .min(0, "Estoque mínimo padrão não pode ser negativo.")
    .max(1000000, "Estoque mínimo padrão máximo é 1.000.000.")
    .default(0),
  defaultSafetyBuffer: z.coerce
    .number({ error: "Buffer padrão inválido." })
    .int("Buffer padrão deve ser inteiro.")
    .min(0, "Buffer padrão não pode ser negativo.")
    .max(1000000, "Buffer padrão máximo é 1.000.000.")
    .default(0),
  autoUpdateCostWithCmp: z.boolean().default(false),
  mlMaxPriceDropPercent: nonNegativeNumber(
    "Trava máxima de queda de preço (%)"
  )
    .max(100, "Trava máxima de queda de preço não pode ultrapassar 100%.")
    .default(0),
  enableAiCopilot: z.boolean().default(true),
  enableMarketplaceIntegrations: z.boolean().default(true),
  auditRetentionDays: z.coerce
    .number({ error: "Retenção de auditoria inválida." })
    .int("Retenção de auditoria deve ser um número inteiro de dias.")
    .min(30, "Retenção mínima de auditoria é 30 dias.")
    .max(3650, "Retenção máxima de auditoria é 3650 dias.")
    .default(180),
  sessionExpirationDays: z.coerce
    .number({ error: "Expiração de sessão inválida." })
    .int("Expiração de sessão deve ser um número inteiro de dias.")
    .min(1, "Expiração mínima da sessão é 1 dia.")
    .max(90, "Expiração máxima da sessão é 90 dias.")
    .default(7),
  forceDefaultPasswordChange: z.boolean().default(false),
});

export const warehouseCreateSchema = z.object({
  name: z
    .string({ error: "Nome do depósito é obrigatório." })
    .trim()
    .min(2, "Nome do depósito deve ter pelo menos 2 caracteres.")
    .max(80, "Nome do depósito deve ter no máximo 80 caracteres."),
  slug: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((val) => (val ? slugify(val) : undefined)),
  type: z.enum(["own", "ml_full", "shopee_full", "third_party"]).default("own"),
  isDefault: z.boolean().default(false),
  active: z.boolean().default(true),
  notes: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const warehouseUpdateSchema = warehouseCreateSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  });

export const stockBalanceConfigSchema = z.object({
  productId: z.coerce.number().int().positive("Produto inválido."),
  warehouseId: z.coerce.number().int().positive("Depósito inválido."),
  minStock: z.coerce
    .number({ error: "Estoque mínimo inválido." })
    .int("Informe um número inteiro.")
    .min(0, "Estoque mínimo não pode ser negativo."),
  safetyBuffer: z.coerce
    .number({ error: "Buffer de segurança inválido." })
    .int("Informe um número inteiro.")
    .min(0, "Buffer de segurança não pode ser negativo."),
});

export const stockMovementCreateSchema = z
  .object({
    productId: z.coerce.number().int().positive("Selecione um produto."),
    warehouseId: z.coerce.number().int().positive("Selecione um depósito."),
    destinationWarehouseId: z
      .preprocess(
        (val) => (val === "" || val === undefined || val === null ? null : val),
        z.coerce.number().int().positive().nullable()
      )
      .optional(),
    type: z.enum([
      "PURCHASE_IN",
      "SALE_OUT",
      "ADJUSTMENT",
      "RESERVE",
      "RELEASE",
      "TRANSFER",
    ]),
    quantity: z.coerce
      .number({ error: "Quantidade inválida." })
      .int("Quantidade deve ser um número inteiro."),
    unitCost: nullableNonNegative("Custo unitário (R$)").optional(),
    updateProductCostPrice: z.boolean().default(false),
    reference: z
      .string()
      .trim()
      .max(100)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    notes: z
      .string()
      .trim()
      .max(400)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((data, ctx) => {
    if (data.type !== "ADJUSTMENT" && data.quantity <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Para este tipo de movimentação, a quantidade deve ser maior que zero.",
      });
    }
    if (data.type === "ADJUSTMENT" && data.quantity === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Informe uma diferença positiva ou negativa diferente de zero.",
      });
    }
    if (data.type === "TRANSFER") {
      if (!data.destinationWarehouseId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationWarehouseId"],
          message: "Selecione o depósito de destino da transferência.",
        });
      } else if (data.destinationWarehouseId === data.warehouseId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationWarehouseId"],
          message: "O depósito de destino deve ser diferente da origem.",
        });
      }
    }
  });

export const mlListingLinkSchema = z.object({
  productId: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.coerce.number().int().positive().nullable()
  ),
});

export const mlPublishSchema = z.object({
  listingIds: z
    .array(z.coerce.number().int().positive())
    .min(1, "Selecione ao menos um anúncio para publicar."),
  includePrice: z.boolean().default(true),
  includeStock: z.boolean().default(false),
});

export const stockCountCreateSchema = z.object({
  warehouseId: z.coerce
    .number({ error: "Selecione o depósito para contagem." })
    .int()
    .positive("Selecione o depósito para contagem."),
  title: z
    .string()
    .trim()
    .max(120, "Título deve ter no máximo 120 caracteres.")
    .optional(),
  notes: z
    .string()
    .trim()
    .max(400, "Observações devem ter no máximo 400 caracteres.")
    .nullable()
    .optional(),
  expiresInHours: z.coerce
    .number({ error: "Validade inválida." })
    .int("Validade deve ser um número inteiro de horas.")
    .min(1, "Validade mínima é 1 hora.")
    .max(168, "Validade máxima é 168 horas (7 dias).")
    .default(24),
});

export const stockCountMobileItemSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
  }),
  z.object({
    action: z.literal("scan"),
    code: z
      .string({ error: "Informe ou escaneie o código do produto." })
      .trim()
      .min(1, "Código do produto em branco.")
      .max(120, "Código muito longo."),
    delta: z.coerce
      .number({ error: "Quantidade inválida." })
      .int("Informe uma quantidade inteira.")
      .min(1, "Quantidade mínima é 1.")
      .max(100000, "Quantidade máxima por leitura é 100.000.")
      .default(1),
  }),
  z.object({
    action: z.literal("set_quantity"),
    productId: z.coerce.number().int().positive(),
    quantity: z.coerce
      .number({ error: "Quantidade inválida." })
      .int("Informe uma quantidade inteira.")
      .min(0, "Quantidade não pode ser negativa.")
      .max(1000000, "Quantidade máxima é 1.000.000."),
  }),
  z.object({
    action: z.literal("remove"),
    productId: z.coerce.number().int().positive(),
  }),
]);

export const stockCountApplySchema = z.object({
  zeroUncounted: z.boolean().default(false),
  notes: z
    .string()
    .trim()
    .max(400, "Observações devem ter no máximo 400 caracteres.")
    .nullable()
    .optional(),
  overrides: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        countedQuantity: z.coerce
          .number()
          .int("Informe um número inteiro.")
          .min(0, "Quantidade não pode ser negativa.")
          .max(1000000),
      })
    )
    .default([]),
});

export const FIXED_COST_CATEGORY_VALUES = [
  "estrutura",
  "pessoal",
  "sistemas",
  "marketing",
  "operacional",
  "outros",
] as const;

export const monthlyFixedCostCreateSchema = z.object({
  name: z
    .string({ error: "Informe o nome do custo fixo." })
    .trim()
    .min(2, "Nome deve ter ao menos 2 caracteres.")
    .max(120, "Nome deve ter no máximo 120 caracteres."),
  category: z.enum(FIXED_COST_CATEGORY_VALUES).default("operacional"),
  amount: positiveNumber("Valor mensal (R$)").max(
    10000000,
    "Valor máximo permitido é R$ 10.000.000,00."
  ),
  active: z.boolean().default(true),
  notes: z
    .string()
    .trim()
    .max(300, "Observações devem ter no máximo 300 caracteres.")
    .nullable()
    .optional(),
});

export const monthlyFixedCostUpdateSchema =
  monthlyFixedCostCreateSchema.partial();

export const salesEstimatesBatchSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        platformId: z.coerce.number().int().positive(),
        monthlyQuantity: z.coerce
          .number({ error: "Quantidade inválida." })
          .int("Informe um número inteiro.")
          .min(0, "Quantidade não pode ser negativa.")
          .max(1000000, "Quantidade máxima é 1.000.000."),
      })
    )
    .min(1, "Envie ao menos um item de volume.")
    .max(2000, "Limite máximo de 2.000 itens por envio."),
});
