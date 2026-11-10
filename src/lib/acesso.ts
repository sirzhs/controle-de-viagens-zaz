import type { ViagensDb } from "./viagens-store.ts";

export type Papel = "consulta" | "admin";
export type Credenciais = {
  ADMIN_CPF?: string | undefined;
  ADMIN_PIN?: string | undefined;
  ADMIN_PASSWORD?: string | undefined;
  CONSULTA_PASSWORD?: string | undefined;
  CONSULTA_CPFS?: string | undefined;
  ACESSO_PEPPER?: string | undefined;
};

export type AcessoDireto = {
  owner_id: string;
  admin_hash: string;
  consulta_hash: string;
};

const cookieName = "viagens_sessao";
const maxAttempts = 6;
const windowMs = 15 * 60 * 1000;
const ttl = { consulta: 8 * 60 * 60, admin: 30 * 60 };
const cpfDigits = (value: string) => value.replace(/\D/g, "");

async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hex(bytes: Uint8Array) {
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
    "SELECT owner_id, admin_hash, consulta_hash FROM viagem_acesso_direto WHERE id = 1",
  );
  return config ?? null;
}

function reply(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function sessionToken(request: Request) {
  return request.headers.get("Cookie")?.split(";").map((value) => value.trim())
    .find((value) => value.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
}

function cookie(request: Request, token: string, age: number) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
}

async function sessionRole(request: Request, db: ViagensDb, owner: string) {
  const token = sessionToken(request);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [row] = await db.all<{ role: Papel }>(
    "SELECT role FROM viagem_sessions WHERE token_hash = ? AND owner_id = ? AND expires_at > ?",
    await digest(token), owner, String(Date.now()),
  );
  return row?.role ?? null;
}

async function revoke(request: Request, db: ViagensDb, owner: string) {
  const token = sessionToken(request);
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    await db.run("DELETE FROM viagem_sessions WHERE token_hash = ? AND owner_id = ?", await digest(token), owner);
  }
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
  const needsPassword = independent || !!direct;
  const adminPassword = config.ADMIN_PASSWORD;
  const consultaPassword = config.CONSULTA_PASSWORD;
  if (independent && (!strongPassword(adminPassword) || !strongPassword(consultaPassword) || adminPassword === consultaPassword)) {
    return reply({ erro: "Configure duas senhas diferentes no servidor para habilitar o acesso." }, 503);
  }
  try {
    if (!["/api/acesso", "/api/acesso/configurar"].includes(url.pathname)) {
      const role = await sessionRole(request, db, owner);
      if (!role) return reply({ erro: "Entre para continuar." }, 401);
      if (request.method !== "GET" && role !== "admin") {
        return reply({ erro: "Somente a administração pode alterar viagens." }, 403);
      }
      return next(role);
    }
    if (url.pathname === "/api/acesso" && request.method === "GET") {
      const papel = await sessionRole(request, db, owner);
      return reply({ papel, podeConfigurar: canSetup && papel === "admin", senhaConsulta: needsPassword });
    }
    const origin = request.headers.get("Origin");
    if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") {
      return reply({ erro: "Origem da operação inválida." }, 403);
    }
    if (url.pathname === "/api/acesso" && request.method === "DELETE") {
      await revoke(request, db, owner);
      return reply({ papel: null, senhaConsulta: needsPassword }, 200, { "Set-Cookie": cookie(request, "", 0) });
    }
    if (request.method !== "POST") return reply({ erro: "Operação indisponível." }, 405);
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
      return reply({ erro: "Formato de envio inválido." }, 415);
    }

    const body = await request.text();
    if (body.length > 1024) return reply({ erro: "Formato de envio inválido." }, 400);
    let input: { cpf?: unknown; senha?: unknown; papel?: unknown; admin?: unknown; consulta?: unknown } | null;
    try { input = JSON.parse(body); } catch { return reply({ erro: "Formato de envio inválido." }, 400); }
    if (url.pathname === "/api/acesso/configurar") {
      if (!canSetup || direct || await sessionRole(request, db, owner) !== "admin") {
        return reply({ erro: "Configuração disponível apenas para a administração no acesso privado." }, 403);
      }
      if (!strongPassword(input?.admin) || !strongPassword(input?.consulta) || input.admin === input.consulta) {
        return reply({ erro: "Use duas senhas diferentes, com pelo menos 14 caracteres, letras e números ou símbolos." }, 400);
      }
      if (!config.ACESSO_PEPPER) return reply({ erro: "A configuração do servidor está incompleta." }, 503);
      const adminHash = await hashPassword(input.admin, config.ACESSO_PEPPER);
      const consultaHash = await hashPassword(input.consulta, config.ACESSO_PEPPER);
      const inserted = await db.run(
        "INSERT INTO viagem_acesso_direto (id, owner_id, admin_hash, consulta_hash) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
        owner, adminHash, consultaHash,
      );
      if (!inserted) return reply({ erro: "O acesso direto já foi configurado." }, 409);
      return reply({ papel: null, senhaConsulta: true, configurado: true }, 200, { "Set-Cookie": cookie(request, "", 0) });
    }
    if (typeof input?.cpf !== "string" || (input.papel !== "admin" && input.papel !== "consulta")) {
      return reply({ erro: "Preencha os dados de acesso." }, 400);
    }

    const role = input.papel;
    const now = Date.now();
    const cutoff = String(now - windowMs);
    const ip = request.headers.get("CF-Connecting-IP");
    const attemptKey = needsPassword && ip ? owner + ":" + await digest(ip) : owner;
    const [attempt] = await db.all<{ hits: number }>(
      `INSERT INTO viagem_login_attempts (owner_id, started_at, hits) VALUES (?, ?, 1)
       ON CONFLICT(owner_id) DO UPDATE SET
         hits = CASE WHEN started_at <= ? THEN 1 ELSE min(hits + 1, 7) END,
         started_at = CASE WHEN started_at <= ? THEN excluded.started_at ELSE started_at END
       RETURNING hits`,
      attemptKey, String(now), cutoff, cutoff,
    );
    if (!attempt || attempt.hits > maxAttempts) {
      return reply({ erro: "Muitas tentativas. Aguarde 15 minutos." }, 429);
    }
    const adminCpf = cpfDigits(config.ADMIN_CPF ?? "");
    if (adminCpf.length !== 11 || (!needsPassword && !config.ADMIN_PIN)) {
      return reply({ erro: "O acesso ainda não foi configurado." }, 503);
    }

    const cpf = cpfDigits(input.cpf);
    const readers = (config.CONSULTA_CPFS ?? "").split(",").map(cpfDigits);
    const permittedCpf = cpf.length === 11 && (role === "admin" ? cpf === adminCpf : cpf === adminCpf || readers.includes(cpf));
    const password = typeof input.senha === "string" && input.senha.length <= 128 ? input.senha : "";
    if (direct && !config.ACESSO_PEPPER) return reply({ erro: "A configuração do servidor está incompleta." }, 503);
    let matches: boolean;
    if (independent) {
      const expected = (role === "admin" ? adminPassword : consultaPassword)!;
      const [actualHash, expectedHash] = await Promise.all([digest(password), digest(expected)]);
      let diff = 0;
      for (let i = 0; i < actualHash.length; i++) diff |= actualHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
      matches = diff === 0;
    } else if (direct && config.ACESSO_PEPPER) {
      matches = await matchesPassword(password, role === "admin" ? direct.admin_hash : direct.consulta_hash, config.ACESSO_PEPPER);
    } else {
      matches = role === "consulta" || password === config.ADMIN_PIN;
    }
    const valid = permittedCpf && matches;
    if (!valid) return reply({ erro: "Dados de acesso inválidos." }, 401);

    await revoke(request, db, owner);
    await db.run("DELETE FROM viagem_sessions WHERE owner_id = ? AND expires_at <= ?", owner, String(now));
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    await db.run("INSERT INTO viagem_sessions (token_hash, owner_id, role, expires_at) VALUES (?, ?, ?, ?)",
      await digest(token), owner, role, String(now + ttl[role] * 1000));
    return reply({ papel: role, podeConfigurar: canSetup && role === "admin", senhaConsulta: needsPassword }, 200, { "Set-Cookie": cookie(request, token, ttl[role]) });
  } catch {
    return reply({ erro: "Não foi possível verificar o acesso. Tente novamente." }, 500);
  }
}
