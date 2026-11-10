import type { ViagensDb } from "./viagens-store.ts";
import { isForeignRequest, readJson } from "./request-security.ts";

export type Papel = "admin";
export type Credenciais = {
  ADMIN_CPF?: string | undefined;
  ADMIN_PIN?: string | undefined;
  ADMIN_PASSWORD?: string | undefined;
  ACESSO_PEPPER?: string | undefined;
};

export type AcessoDireto = {
  owner_id: string;
  admin_hash: string;
};

const maxAttemptsPerIp = 6;
const maxAdminAttempts = 30;
const windowMs = 15 * 60 * 1000;
const sessionTtl = 30 * 60;
const cpfDigits = (value: string) => value.replace(/\D/g, "");

export async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return hex(new Uint8Array(hash));
}

export function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function derive(password: string, salt: string, pepper: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(pepper + ":" + password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 100_000,
  }, key, 256);
  return hex(new Uint8Array(bits));
}

async function hashPassword(password: string, pepper: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return salt + ":" + await derive(password, salt, pepper);
}

async function matchesPassword(password: string, saved: string, pepper: string) {
  const [salt, expected] = saved.split(":");
  if (!salt || !expected) return false;
  const actual = await derive(password, salt, pepper);
  let diff = actual.length ^ expected.length;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export function strongPassword(password: unknown): password is string {
  return typeof password === "string" && password.trim().length >= 14 && password.length <= 128
    && /[A-Za-z]/.test(password) && /[^A-Za-z\s]/.test(password);
}

export async function getAcessoDireto(db: ViagensDb) {
  const [config] = await db.all<AcessoDireto>(
    "SELECT owner_id, admin_hash FROM viagem_acesso_direto WHERE id = 1",
  );
  return config ?? null;
}

function reply(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function cookieName(request: Request) {
  return new URL(request.url).protocol === "https:" ? "__Host-viagens_sessao" : "viagens_sessao";
}

function sessionToken(request: Request) {
  const name = cookieName(request) + "=";
  const value = request.headers.get("Cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(name))?.slice(name.length);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

function cookie(request: Request, token: string, age: number) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
}

function sessionDigest(token: string, credentials: Credenciais | null) {
  if (!credentials) return digest(token);
  return digest(JSON.stringify(["viagens-session-v2", token, credentials.ADMIN_CPF, credentials.ADMIN_PASSWORD]));
}

async function sessionRole(request: Request, db: ViagensDb, owner: string, credentials: Credenciais | null) {
  const token = sessionToken(request);
  if (!token) return null;
  const [row] = await db.all<{ role: Papel }>(
    "SELECT role FROM viagem_sessions WHERE token_hash = ? AND owner_id = ? AND role = 'admin' AND expires_at > ?",
    await sessionDigest(token, credentials), owner, String(Date.now()),
  );
  return row?.role ?? null;
}

async function revoke(request: Request, db: ViagensDb, owner: string, credentials: Credenciais | null) {
  const token = sessionToken(request);
  if (!token) return;
  await db.run("DELETE FROM viagem_sessions WHERE token_hash = ? AND owner_id = ?",
    await sessionDigest(token, credentials), owner);
}

async function reserveAttempt(db: ViagensDb, key: string, now: number, max: number) {
  const cutoff = String(now - windowMs);
  const [attempt] = await db.all<{ hits: number; started_at: number }>(
    `INSERT INTO viagem_login_attempts (owner_id, started_at, hits) VALUES (?, ?, 1)
     ON CONFLICT(owner_id) DO UPDATE SET
       hits = CASE WHEN started_at <= ? THEN 1 ELSE min(hits + 1, CAST(? AS INTEGER)) END,
       started_at = CASE WHEN started_at <= ? THEN excluded.started_at ELSE started_at END
     RETURNING hits, started_at`,
    key, String(now), cutoff, String(max + 1), cutoff,
  );
  if (!attempt) throw new Error("Contador de tentativas indisponível.");
  return attempt.hits > max ? Math.max(1, Math.ceil((attempt.started_at + windowMs - now) / 1000)) : 0;
}

export async function withAcesso(
  request: Request,
  db: ViagensDb,
  owner: string,
  config: Credenciais,
  next: (role: Papel) => Promise<Response>,
  direct: AcessoDireto | null = null,
  canSetup = false,
  independent = false,
) {
  const url = new URL(request.url);
  const sessionCredentials = independent ? config : null;
  const adminPassword = config.ADMIN_PASSWORD;
  if (independent && !strongPassword(adminPassword)) {
    return reply({ erro: "Configure a senha do administrador no servidor para habilitar o acesso." }, 503);
  }
  try {
    if (!["/api/acesso", "/api/acesso/configurar"].includes(url.pathname)) {
      const role = await sessionRole(request, db, owner, sessionCredentials);
      if (!role) return reply({ erro: "Entre para continuar." }, 401);
      return await next(role);
    }
    if (url.pathname === "/api/acesso" && request.method === "GET") {
      const papel = await sessionRole(request, db, owner, sessionCredentials);
      return reply({ papel, podeConfigurar: canSetup && papel === "admin" });
    }
    if (isForeignRequest(request)) {
      return reply({ erro: "Origem da operação inválida." }, 403);
    }
    if (url.pathname === "/api/acesso" && request.method === "DELETE") {
      await revoke(request, db, owner, sessionCredentials);
      return reply({ papel: null }, 200, { "Set-Cookie": cookie(request, "", 0) });
    }
    if (request.method !== "POST") return reply({ erro: "Operação indisponível." }, 405);
    const configuring = url.pathname === "/api/acesso/configurar";
    if (configuring && (!canSetup || direct || await sessionRole(request, db, owner, sessionCredentials) !== "admin")) {
      return reply({ erro: "Configuração disponível apenas para a administração no acesso privado." }, 403);
    }
    const payload = await readJson(request, 1024);
    if (!payload.ok) return reply({ erro: "Formato de envio inválido." }, payload.status);
    const input = payload.data as { cpf?: unknown; senha?: unknown; papel?: unknown; admin?: unknown } | null;
    if (configuring) {
      if (!strongPassword(input?.admin)) {
        return reply({ erro: "Use pelo menos 14 caracteres, com letras e números ou símbolos." }, 400);
      }
      if (!config.ACESSO_PEPPER) return reply({ erro: "A configuração do servidor está incompleta." }, 503);
      const adminHash = await hashPassword(input.admin, config.ACESSO_PEPPER);
      const inserted = await db.run(
        "INSERT INTO viagem_acesso_direto (id, owner_id, admin_hash, consulta_hash) VALUES (1, ?, ?, '') ON CONFLICT(id) DO NOTHING",
        owner, adminHash,
      );
      if (!inserted) return reply({ erro: "O acesso direto já foi configurado." }, 409);
      return reply({ papel: null, configurado: true }, 200, { "Set-Cookie": cookie(request, "", 0) });
    }
    if (input?.papel !== undefined && input.papel !== "admin") {
      return reply({ erro: "Acesso exclusivo para a administração." }, 403);
    }
    if (typeof input?.cpf !== "string") {
      return reply({ erro: "Preencha os dados de acesso." }, 400);
    }

    const adminCpf = cpfDigits(config.ADMIN_CPF ?? "");
    if (adminCpf.length !== 11 || (!independent && !direct && !config.ADMIN_PIN)) {
      return reply({ erro: "O acesso ainda não foi configurado." }, 503);
    }

    const permittedCpf = cpfDigits(input.cpf) === adminCpf;
    const now = Date.now();
    const ip = independent ? request.headers.get("CF-Connecting-IP") : null;
    const attemptKey = ip ? owner + ":" + await digest(ip) : owner;
    let retryAfter = await reserveAttempt(db, attemptKey, now, maxAttemptsPerIp);
    if (!retryAfter && independent && permittedCpf) {
      retryAfter = await reserveAttempt(db, `${owner}:login:admin`, now, maxAdminAttempts);
    }
    if (retryAfter) {
      return reply({ erro: "Muitas tentativas. Tente novamente mais tarde." }, 429, { "Retry-After": String(retryAfter) });
    }
    const password = typeof input.senha === "string" && input.senha.length <= 128 ? input.senha : "";
    if (direct && !config.ACESSO_PEPPER) return reply({ erro: "A configuração do servidor está incompleta." }, 503);
    let matches: boolean;
    if (independent) {
      const expected = adminPassword!;
      const [actualHash, expectedHash] = await Promise.all([digest(password), digest(expected)]);
      let diff = 0;
      for (let i = 0; i < actualHash.length; i++) diff |= actualHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
      matches = diff === 0;
    } else if (direct && config.ACESSO_PEPPER) {
      matches = await matchesPassword(password, direct.admin_hash, config.ACESSO_PEPPER);
    } else {
      matches = password === config.ADMIN_PIN;
    }
    const valid = permittedCpf && matches;
    if (!valid) return reply({ erro: "Dados de acesso inválidos." }, 401);

    await revoke(request, db, owner, sessionCredentials);
    await db.run("DELETE FROM viagem_sessions WHERE owner_id = ? AND expires_at <= ?", owner, String(now));
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await db.run("INSERT INTO viagem_sessions (token_hash, owner_id, role, expires_at) VALUES (?, ?, 'admin', ?)",
      await sessionDigest(token, sessionCredentials), owner, String(now + sessionTtl * 1000));
    return reply({ papel: "admin", podeConfigurar: canSetup }, 200, { "Set-Cookie": cookie(request, token, sessionTtl) });
  } catch {
    return reply({ erro: "Não foi possível verificar o acesso. Tente novamente." }, 500);
  }
}
