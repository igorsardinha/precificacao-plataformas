import { prisma } from "./prisma";

export const LOGIN_MAX_ATTEMPTS_EMAIL = 5;
export const LOGIN_MAX_ATTEMPTS_IP = 20;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_BLOCK_MS = 15 * 60 * 1000;

export interface RateLimitEvalInput {
  attempts: number;
  windowStart: Date;
  blockedUntil: Date | null;
  now: Date;
  maxAttempts: number;
  windowMs: number;
  blockMs: number;
}

export interface RateLimitEvalResult {
  allowed: boolean;
  nextAttempts: number;
  nextWindowStart: Date;
  nextBlockedUntil: Date | null;
  retryAfterSeconds: number;
}

export function evaluateRateLimitState(
  input: RateLimitEvalInput
): RateLimitEvalResult {
  const {
    attempts,
    windowStart,
    blockedUntil,
    now,
    maxAttempts,
    windowMs,
    blockMs,
  } = input;

  if (blockedUntil && blockedUntil.getTime() > now.getTime()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((blockedUntil.getTime() - now.getTime()) / 1000)
    );
    return {
      allowed: false,
      nextAttempts: attempts,
      nextWindowStart: windowStart,
      nextBlockedUntil: blockedUntil,
      retryAfterSeconds,
    };
  }

  const windowExpired = now.getTime() - windowStart.getTime() >= windowMs;
  const effectiveAttempts = windowExpired ? 0 : attempts;
  const effectiveWindowStart = windowExpired ? now : windowStart;
  const nextAttempts = effectiveAttempts + 1;

  if (nextAttempts >= maxAttempts) {
    const nextBlockedUntil = new Date(now.getTime() + blockMs);
    return {
      allowed: false,
      nextAttempts,
      nextWindowStart: effectiveWindowStart,
      nextBlockedUntil,
      retryAfterSeconds: Math.ceil(blockMs / 1000),
    };
  }

  return {
    allowed: true,
    nextAttempts,
    nextWindowStart: effectiveWindowStart,
    nextBlockedUntil: null,
    retryAfterSeconds: 0,
  };
}

function buildEmailKey(email: string): string {
  return `email:${email.trim().toLowerCase()}`;
}

function buildIpKey(ip: string): string {
  return `ip:${ip.trim()}`;
}

export async function checkLoginRateLimit(
  email: string,
  ip: string | null
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  try {
    const keys = [buildEmailKey(email)];
    if (ip) keys.push(buildIpKey(ip));

    const now = new Date();
    const records = await prisma.loginAttempt.findMany({
      where: {
        key: { in: keys },
        blockedUntil: { gt: now },
      },
      select: { blockedUntil: true },
    });

    if (records.length === 0) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const maxBlockedUntilMs = Math.max(
      ...records.map((r) => r.blockedUntil?.getTime() ?? 0)
    );
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((maxBlockedUntilMs - now.getTime()) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  } catch (error) {
    console.error("Rate limit check fallback:", error);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

async function recordFailureForKey(
  key: string,
  maxAttempts: number,
  now: Date
): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
  const existing = await prisma.loginAttempt.findUnique({
    where: { key },
    select: { attempts: true, windowStart: true, blockedUntil: true },
  });

  if (!existing) {
    const firstState = evaluateRateLimitState({
      attempts: 0,
      windowStart: now,
      blockedUntil: null,
      now,
      maxAttempts,
      windowMs: LOGIN_WINDOW_MS,
      blockMs: LOGIN_BLOCK_MS,
    });

    await prisma.loginAttempt.create({
      data: {
        key,
        attempts: firstState.nextAttempts,
        windowStart: firstState.nextWindowStart,
        blockedUntil: firstState.nextBlockedUntil,
      },
    });

    return {
      blocked: !firstState.allowed,
      retryAfterSeconds: firstState.retryAfterSeconds,
    };
  }

  const nextState = evaluateRateLimitState({
    attempts: existing.attempts,
    windowStart: existing.windowStart,
    blockedUntil: existing.blockedUntil,
    now,
    maxAttempts,
    windowMs: LOGIN_WINDOW_MS,
    blockMs: LOGIN_BLOCK_MS,
  });

  await prisma.loginAttempt.update({
    where: { key },
    data: {
      attempts: nextState.nextAttempts,
      windowStart: nextState.nextWindowStart,
      blockedUntil: nextState.nextBlockedUntil,
    },
  });

  return {
    blocked: !nextState.allowed,
    retryAfterSeconds: nextState.retryAfterSeconds,
  };
}

export async function registerFailedLoginAttempt(
  email: string,
  ip: string | null
): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
  try {
    const now = new Date();
    const results: Array<{ blocked: boolean; retryAfterSeconds: number }> = [
      await recordFailureForKey(
        buildEmailKey(email),
        LOGIN_MAX_ATTEMPTS_EMAIL,
        now
      ),
    ];

    if (ip) {
      results.push(
        await recordFailureForKey(buildIpKey(ip), LOGIN_MAX_ATTEMPTS_IP, now)
      );
    }

    const blockedResult = results.find((r) => r.blocked);
    if (blockedResult) {
      return {
        blocked: true,
        retryAfterSeconds: Math.max(...results.map((r) => r.retryAfterSeconds)),
      };
    }

    return { blocked: false, retryAfterSeconds: 0 };
  } catch (error) {
    console.error("Rate limit register fallback:", error);
    return { blocked: false, retryAfterSeconds: 0 };
  }
}

export async function clearLoginAttempts(email: string): Promise<void> {
  try {
    await prisma.loginAttempt.deleteMany({
      where: { key: buildEmailKey(email) },
    });
  } catch (error) {
    console.error("Rate limit clear fallback:", error);
  }
}
