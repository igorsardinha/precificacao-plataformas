import { PrismaClient } from "@prisma/client";
import { FEE_TABLE_PRESETS } from "../src/lib/fee-presets";
import { buildMercadoLivreSeedTables } from "../src/lib/mercadolivre-shipping-data";
import { hashPassword } from "../src/lib/password";
import {
  ALL_PERMISSION_CODES,
  PERMISSION_CATALOG,
  type PermissionCode,
} from "../src/lib/permissions";

const prisma = new PrismaClient();

async function syncRolePermissions(
  roleId: string,
  codes: readonly PermissionCode[],
  permissionMap: Map<string, string>
) {
  const targetPermissionIds = codes
    .map((code) => permissionMap.get(code))
    .filter((id): id is string => Boolean(id));

  await prisma.$transaction([
    prisma.rolePermission.deleteMany({
      where: { roleId },
    }),
    prisma.rolePermission.createMany({
      data: targetPermissionIds.map((permissionId) => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    }),
  ]);
}

async function main() {
  console.log("Iniciando seed do banco de dados...");

  // 1. Permissões
  const permissionMap = new Map<string, string>();
  for (const item of PERMISSION_CATALOG) {
    const permission = await prisma.permission.upsert({
      where: { code: item.code },
      update: {
        name: item.name,
        module: item.module,
        description: item.description,
      },
      create: {
        code: item.code,
        name: item.name,
        module: item.module,
        description: item.description,
      },
    });
    permissionMap.set(permission.code, permission.id);
  }

  // 2. Perfis de Acesso
  const roleDefinitions: Array<{
    name: string;
    slug: string;
    description: string;
    isSystem: boolean;
    permissions: PermissionCode[];
  }> = [
    {
      name: "Administrador",
      slug: "admin",
      description: "Acesso total a todos os módulos, usuários e permissões.",
      isSystem: true,
      permissions: ALL_PERMISSION_CODES,
    },
    {
      name: "Gestor de Precificação",
      slug: "pricing-manager",
      description:
        "Gerencia produtos e N plataformas de venda, com visualização de usuários e perfis.",
      isSystem: false,
      permissions: [
        "dashboard:view",
        "reports:view",
        "reports:export",
        "history:view",
        "finance:view",
        "finance:manage",
        "finance:estimates",
        "calculator:view",
        "calculator:edit",
        "calculator:export",
        "calculator:simulate_ads",
        "pricing_tables:view",
        "pricing_tables:create",
        "pricing_tables:edit",
        "pricing_tables:delete",
        "pricing_options:view",
        "pricing_options:manage",
        "platforms:view",
        "platforms:create",
        "platforms:edit",
        "platforms:delete",
        "shipping:view",
        "shipping:manage",
        "fees:view",
        "fees:manage",
        "products:view",
        "products:create",
        "products:edit",
        "products:delete",
        "products:import",
        "negotiations:view",
        "negotiations:create",
        "negotiations:edit",
        "negotiations:delete",
        "negotiations:import",
        "inventory:view",
        "inventory:manage",
        "inventory:import",
        "inventory:count",
        "ai:use",
        "ai:optimizer",
        "integrations:view",
        "integrations:manage",
        "integrations:publish",
        "users:view",
        "roles:view",
        "settings:view",
        "parameters:view",
        "manual:view",
      ],
    },
    {
      name: "Operador de Catálogo",
      slug: "catalog-operator",
      description: "Cadastra e atualiza produtos e consulta plataformas.",
      isSystem: false,
      permissions: [
        "dashboard:view",
        "calculator:view",
        "pricing_tables:view",
        "platforms:view",
        "shipping:view",
        "fees:view",
        "products:view",
        "products:create",
        "products:edit",
        "products:import",
        "negotiations:view",
        "negotiations:create",
        "negotiations:edit",
        "negotiations:import",
        "inventory:view",
        "inventory:manage",
        "inventory:import",
        "inventory:count",
        "manual:view",
      ],
    },
    {
      name: "Visualizador",
      slug: "viewer",
      description: "Acesso somente leitura ao dashboard, produtos e plataformas.",
      isSystem: false,
      permissions: [
        "dashboard:view",
        "reports:view",
        "history:view",
        "finance:view",
        "calculator:view",
        "pricing_tables:view",
        "pricing_options:view",
        "platforms:view",
        "shipping:view",
        "fees:view",
        "products:view",
        "inventory:view",
        "negotiations:view",
        "integrations:view",
        "manual:view",
      ],
    },
  ];

  const roleMap = new Map<string, string>();
  for (const def of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { slug: def.slug },
      update: {
        name: def.name,
        description: def.description,
        isSystem: def.isSystem,
      },
      create: {
        name: def.name,
        slug: def.slug,
        description: def.description,
        isSystem: def.isSystem,
      },
    });
    roleMap.set(role.slug, role.id);
    await syncRolePermissions(role.id, def.permissions, permissionMap);
  }

  // 3. Usuário Administrador padrão
  const adminRoleId = roleMap.get("admin");
  if (!adminRoleId) {
    throw new Error("Perfil admin não encontrado após criação.");
  }

  const seedAdminName =
    process.env.SEED_ADMIN_NAME?.trim() || "Administrador Principal";
  const seedAdminEmail =
    process.env.SEED_ADMIN_EMAIL?.trim() || "admin@precificacao.local";
  const seedAdminPassword =
    process.env.SEED_ADMIN_PASSWORD?.trim() || "Admin@123";

  await prisma.user.upsert({
    where: { email: seedAdminEmail },
    update: {
      name: seedAdminName,
      roleId: adminRoleId,
      active: true,
    },
    create: {
      name: seedAdminName,
      email: seedAdminEmail,
      passwordHash: hashPassword(seedAdminPassword),
      usesDefaultPassword: seedAdminPassword === "Admin@123",
      roleId: adminRoleId,
      active: true,
    },
  });

  // 4. Plataformas iniciais (base extensível para N plataformas)
  const initialPlatforms = [
    {
      name: "Shopee",
      slug: "shopee",
      color: "#ee4d2d",
      commissionRate: 20.0,
      fixedFee: 4.0,
      notes: "Comissão padrão + taxa fixa por item vendido (configuração inicial).",
      active: true,
    },
    {
      name: "Mercado Livre",
      slug: "mercado-livre",
      color: "#eab308",
      commissionRate: 16.0,
      fixedFee: 6.0,
      notes: "Base para anúncios Clássico/Premium e custo fixo abaixo do teto.",
      active: true,
    },
    {
      name: "TikTok Shop",
      slug: "tiktok-shop",
      color: "#0f172a",
      commissionRate: 6.0,
      fixedFee: 2.0,
      notes: "Comissão promocional inicial + taxa fixa operacional.",
      active: true,
    },
  ];

  for (const platform of initialPlatforms) {
    const savedPlatform = await prisma.platform.upsert({
      where: { slug: platform.slug },
      update: {},
      create: platform,
    });

    if (savedPlatform.slug === "mercado-livre") {
      const mlTables = buildMercadoLivreSeedTables();
      for (const tableDef of mlTables) {
        const table = await prisma.shippingTable.upsert({
          where: {
            platformId_slug: {
              platformId: savedPlatform.id,
              slug: tableDef.slug,
            },
          },
          update: {
            name: tableDef.name,
            description: tableDef.description,
            reputationLevel: tableDef.reputationLevel,
            shippingType: tableDef.shippingType,
            capHalfPriceBelow: tableDef.capHalfPriceBelow,
            minCost: tableDef.minCost,
            freeShippingMandatoryFrom: tableDef.freeShippingMandatoryFrom,
          },
          create: {
            platformId: savedPlatform.id,
            name: tableDef.name,
            slug: tableDef.slug,
            description: tableDef.description,
            reputationLevel: tableDef.reputationLevel,
            shippingType: tableDef.shippingType,
            capHalfPriceBelow: tableDef.capHalfPriceBelow,
            minCost: tableDef.minCost,
            freeShippingMandatoryFrom: tableDef.freeShippingMandatoryFrom,
            active: tableDef.active,
          },
        });

        const existingRulesCount = await prisma.shippingCostRule.count({
          where: { tableId: table.id },
        });

        if (existingRulesCount === 0) {
          await prisma.shippingCostRule.createMany({
            data: tableDef.rules.map((rule) => ({
              tableId: table.id,
              weightMinKg: rule.weightMinKg,
              weightMaxKg: rule.weightMaxKg,
              priceMin: rule.priceMin,
              priceMax: rule.priceMax,
              cost: rule.cost,
            })),
          });
        }
      }
    }

    const feePresetSlugsForPlatform =
      savedPlatform.slug === "shopee"
        ? ["shopee-2026-cnpj"]
        : savedPlatform.slug === "tiktok-shop"
          ? ["tiktok-shop-2026-padrao", "tiktok-shop-2026-programa-frete"]
          : [];

    for (const presetSlug of feePresetSlugsForPlatform) {
      const preset = FEE_TABLE_PRESETS.find((p) => p.slug === presetSlug);
      if (!preset) continue;

      const feeTable = await prisma.feeTable.upsert({
        where: {
          platformId_slug: {
            platformId: savedPlatform.id,
            slug: preset.slug,
          },
        },
        update: {
          name: preset.name,
          description: preset.description,
          sellerType: preset.sellerType,
          extraPercentRate: preset.extraPercentRate,
          extraPercentMaxCap: preset.extraPercentMaxCap,
          fixedFeeHalfPriceBelow: preset.fixedFeeHalfPriceBelow,
        },
        create: {
          platformId: savedPlatform.id,
          name: preset.name,
          slug: preset.slug,
          description: preset.description,
          sellerType: preset.sellerType,
          extraPercentRate: preset.extraPercentRate,
          extraPercentMaxCap: preset.extraPercentMaxCap,
          fixedFeeHalfPriceBelow: preset.fixedFeeHalfPriceBelow,
          active: true,
        },
      });

      const existingFeeRulesCount = await prisma.feeRule.count({
        where: { tableId: feeTable.id },
      });

      if (existingFeeRulesCount === 0) {
        await prisma.feeRule.createMany({
          data: preset.rules.map((rule) => ({
            tableId: feeTable.id,
            priceMin: rule.priceMin,
            priceMax: rule.priceMax,
            commissionRate: rule.commissionRate,
            fixedFee: rule.fixedFee,
          })),
        });
      }
    }
  }

  // 5. Produtos de exemplo (cadastro mínimo: SKU, nome, id, peso, largura, comprimento, altura, custo)
  const initialProducts = [
    {
      sku: "SKU-001",
      ean: "7891000000018",
      name: "Fone Bluetooth TWS Compacto",
      weight: 0.18,
      width: 10.0,
      length: 12.0,
      height: 4.5,
      costPrice: 35.0,
    },
    {
      sku: "SKU-002",
      ean: "7891000000025",
      name: "Suporte Articulado de Mesa para Celular",
      weight: 0.42,
      width: 14.0,
      length: 18.0,
      height: 6.0,
      costPrice: 24.5,
    },
  ];

  for (const product of initialProducts) {
    const saved = await prisma.product.upsert({
      where: { sku: product.sku },
      update: {},
      create: product,
    });
    if (Number(saved.costPrice) === 0 || saved.ean === null) {
      await prisma.product.update({
        where: { id: saved.id },
        data: {
          ...(Number(saved.costPrice) === 0
            ? { costPrice: product.costPrice }
            : {}),
          ...(saved.ean === null ? { ean: product.ean } : {}),
        },
      });
    }
  }

  // 6. Tipos de Tabela e Tipos de Precificação padrão
  const initialTableTypes = ["Padrão", "Promocional", "Campanha", "Atacado"];
  for (const name of initialTableTypes) {
    await prisma.pricingTableType.upsert({
      where: { name },
      update: {},
      create: { name, active: true },
    });
  }

  const initialPricingTypes = ["Clássico", "Premium", "Full", "Normal"];
  for (const name of initialPricingTypes) {
    await prisma.pricingType.upsert({
      where: { name },
      update: {},
      create: { name, active: true },
    });
  }

  // 7. Configurações padrão da empresa (Branding)
  await prisma.companySettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  // 8. Depósito padrão de estoque
  await prisma.warehouse.upsert({
    where: { slug: "estoque-principal" },
    update: {},
    create: {
      name: "Estoque Principal",
      slug: "estoque-principal",
      type: "own",
      isDefault: true,
      active: true,
      notes: "Depósito padrão para controle de saldo próprio e expedição.",
    },
  });

  console.log("Seed concluído com sucesso.");
}

main()
  .catch((error) => {
    console.error("Erro ao executar seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
