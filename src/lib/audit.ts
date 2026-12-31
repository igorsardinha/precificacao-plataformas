import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type AuditAction =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "IMPORT"
  | "LOGIN"
  | "LOGIN_FAILED"
  | "PASSWORD_CHANGE"
  | "CLEANUP";

export type AuditEntity =
  | "auth"
  | "product"
  | "negotiation"
  | "platform"
  | "shipping_table"
  | "fee_table"
  | "pricing"
  | "pricing_table"
  | "pricing_option"
  | "user"
  | "role"
  | "parameters"
  | "branding"
  | "maintenance"
  | "inventory"
  | "ai"
  | "integration"
  | "finance";

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CREATE: "Criação",
  UPDATE: "Atualização",
  DELETE: "Exclusão",
  IMPORT: "Importação",
  LOGIN: "Login",
  LOGIN_FAILED: "Falha de Login",
  PASSWORD_CHANGE: "Troca de Senha",
  CLEANUP: "Limpeza",
};

export const AUDIT_ENTITY_LABELS: Record<AuditEntity, string> = {
  auth: "Autenticação",
  product: "Produtos",
  negotiation: "Condições Comerciais",
  platform: "Plataformas",
  shipping_table: "Tabelas de Frete",
  fee_table: "Tabelas de Taxas",
  pricing: "Precificação",
  pricing_table: "Tabelas Salvas",
  pricing_option: "Tipos de Precificação",
  user: "Usuários",
  role: "Perfis",
  parameters: "Parâmetros",
  branding: "Personalização",
  maintenance: "Manutenção",
  inventory: "Estoque",
  ai: "Inteligência Artificial",
  integration: "Integrações",
  finance: "Financeiro",
};

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "currentpassword",
  "newpassword",
  "confirmpassword",
  "token",
  "tokenhash",
  "secret",
  "authorization",
]);

function sanitizeRecursive(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[profundidade máxima]";
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();

  if (typeof value === "string") {
    if (value.startsWith("data:image/") || value.length > 240) {
      return value.startsWith("data:image/")
        ? "[imagem omitida]"
        : `${value.slice(0, 200)}…`;
    }
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeRecursive(item, depth + 1));
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        continue;
      }
      if (v !== undefined) {
        out[k] = sanitizeRecursive(v, depth + 1);
      }
    }
    return out;
  }

  return String(value);
}

export function sanitizeAuditDetails(
  value: unknown
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return sanitizeRecursive(value) as Prisma.InputJsonValue;
}

export function extractRequestIp(request?: Request): string | null {
  if (!request) return null;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  return null;
}

export interface RecordAuditLogInput {
  userId?: string | null;
  userName: string;
  userEmail?: string | null;
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string | number | null;
  summary: string;
  details?: unknown;
  ipAddress?: string | null;
  request?: Request;
}

export async function recordAuditLog(
  input: RecordAuditLogInput
): Promise<void> {
  try {
    const resolvedIp =
      input.ipAddress !== undefined
        ? input.ipAddress
        : extractRequestIp(input.request);

    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        userName: input.userName.slice(0, 120),
        userEmail: input.userEmail ? input.userEmail.slice(0, 160) : null,
        action: input.action,
        entity: input.entity,
        entityId:
          input.entityId !== undefined && input.entityId !== null
            ? String(input.entityId).slice(0, 120)
            : null,
        summary: input.summary.slice(0, 300),
        details: sanitizeAuditDetails(input.details),
        ipAddress: resolvedIp,
      },
    });
  } catch (error) {
    console.error("Audit log write skipped:", error);
  }
}
