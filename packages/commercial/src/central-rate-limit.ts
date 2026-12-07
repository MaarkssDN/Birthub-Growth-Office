/**
 * ABS05-T05 — Rate limiting centralizado (Onda 27 parcial / pendência herdada).
 *
 * ANTES: cada rota tinha seu próprio `RateLimiter` em memória na API
 * (login 5/IP/5min, capture 10/IP/1h, ai-diagnose 20/ator/1h, ai-task
 * 20/ator/1h) — contadores por instância, sem compartilhamento com o
 * worker. (O briefing da onda citava "60/h por agente"; o código real tem
 * 20/h por ator em ai-task/ai-diagnose — a política abaixo preserva os
 * limites REAIS do código, não o número do briefing.)
 *
 * DEPOIS: UMA política (`CENTRAL_RATE_LIMIT_POLICIES`) e UM contador por
 * chave, atrás do backend `RateLimitBackend`. Backend padrão: memória
 * (fallback honesto). Backend de produção: Redis 127.0.0.1:6387, via
 * `RedisRateLimitBackend` — cliente RESP mínimo sobre `node:net` (INCR +
 * PEXPIRE), sem nova dependência; API e worker instanciam o MESMO backend
 * (mesmo host/porta, mesmo prefixo de chave `bgo:ratelimit:`), logo o
 * contador é compartilhado entre processos. `check()` sempre informa qual
 * backend respondeu; se o Redis cair, o limiter degrada para memória e
 * registra `backend: "memory-fallback"` + o erro — nunca finge Redis.
 */

import net from "node:net";

export interface RateLimitPolicy {
  key: string;
  limit: number;
  windowMs: number;
  scope: "ip" | "actor" | "recipient" | "domain" | "workspace";
  description: string;
}

/**
 * Política central — limites REAIS do código pré-ABS05, unificados.
 * Novos limites (outreach) seguem os mesmos valores dos adapters da Onda 26.
 */
export const CENTRAL_RATE_LIMIT_POLICIES: Record<string, RateLimitPolicy> = {
  login: { key: "login", limit: 5, windowMs: 5 * 60 * 1000, scope: "ip", description: "login por IP" },
  capture: { key: "capture", limit: 10, windowMs: 60 * 60 * 1000, scope: "ip", description: "captura pública por IP" },
  "ai-diagnose": { key: "ai-diagnose", limit: 20, windowMs: 60 * 60 * 1000, scope: "actor", description: "diagnóstico Meridian por ator" },
  "ai-task": { key: "ai-task", limit: 20, windowMs: 60 * 60 * 1000, scope: "actor", description: "agent-task por ator" },
  "outreach-recipient": { key: "outreach-recipient", limit: 3, windowMs: 60 * 60 * 1000, scope: "recipient", description: "mensagens por destinatário" },
  "outreach-domain": { key: "outreach-domain", limit: 20, windowMs: 60 * 60 * 1000, scope: "domain", description: "mensagens por domínio" },
  "mission-enqueue": { key: "mission-enqueue", limit: 60, windowMs: 60 * 60 * 1000, scope: "actor", description: "enfileiramento de missões por ator" },
};

export interface RateLimitBackend {
  readonly name: string;
  /** Incrementa o contador da chave na janela; retorna a contagem atual. */
  increment(key: string, windowMs: number): Promise<number>;
  close?(): Promise<void>;
}

export interface RateLimitCheck {
  allowed: boolean;
  limit: number;
  remaining: number;
  count: number;
  backend: string;
  policy: string;
}

export class MemoryRateLimitBackend implements RateLimitBackend {
  readonly name = "memory";
  private buckets = new Map<string, { count: number; resetAt: number }>();

  async increment(key: string, windowMs: number): Promise<number> {
    const now = Date.now();
    const b = this.buckets.get(key);
    if (!b || b.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return 1;
    }
    b.count += 1;
    return b.count;
  }
}

/**
 * Cliente RESP mínimo (fala o protocolo do Redis sem dependências).
 * Comandos usados: INCR, PEXPIRE, PING. Uma conexão persistente, comandos
 * sequenciais via cadeia de promises. Erro de socket → rejeita (o limiter
 * trata como fallback para memória).
 */
export class RespRedisClient {
  private socket: net.Socket | null = null;
  private buffer = Buffer.alloc(0);
  private pending: { resolve: (v: unknown) => void; reject: (e: Error) => void }[] = [];
  private chain: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(
    private host = "127.0.0.1",
    private port = 6387,
  ) {}

  private ensureConnected(): Promise<net.Socket> {
    if (this.socket && !this.socket.destroyed) return Promise.resolve(this.socket);
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      const onError = (err: Error) => {
        socket.destroy();
        reject(err);
      };
      socket.once("error", onError);
      socket.once("connect", () => {
        socket.removeListener("error", onError);
        socket.on("error", () => {
          this.socket = null;
        });
        socket.on("data", (chunk: Buffer) => this.onData(chunk));
        this.socket = socket;
        resolve(socket);
      });
    });
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const parsed = this.tryParse();
      if (parsed === null) return;
      const waiter = this.pending.shift();
      if (waiter) {
        if (parsed instanceof Error) waiter.reject(parsed);
        else waiter.resolve(parsed);
      }
    }
  }

  /** Parse de UMA resposta RESP simples (:int, +OK, -ERR, $bulk, *array). */
  private tryParse(): unknown | null {
    if (this.buffer.length === 0) return null;
    const type = String.fromCharCode(this.buffer[0] ?? 0);
    const eol = this.buffer.indexOf("\r\n");
    if (eol === -1) return null;
    const line = this.buffer.subarray(1, eol).toString("utf8");
    if (type === "+") {
      this.buffer = this.buffer.subarray(eol + 2);
      return line;
    }
    if (type === ":") {
      this.buffer = this.buffer.subarray(eol + 2);
      return Number(line);
    }
    if (type === "-") {
      this.buffer = this.buffer.subarray(eol + 2);
      return new Error(`redis: ${line}`);
    }
    if (type === "$") {
      const len = Number(line);
      if (len === -1) {
        this.buffer = this.buffer.subarray(eol + 2);
        return null;
      }
      if (this.buffer.length < eol + 2 + len + 2) return null;
      const value = this.buffer.subarray(eol + 2, eol + 2 + len).toString("utf8");
      this.buffer = this.buffer.subarray(eol + 2 + len + 2);
      return value;
    }
    if (type === "*") {
      const count = Number(line);
      this.buffer = this.buffer.subarray(eol + 2);
      const items: unknown[] = [];
      for (let i = 0; i < count; i++) {
        const item = this.tryParse();
        if (item === null && this.buffer.length === 0) return null;
        items.push(item);
      }
      return items;
    }
    return new Error(`redis: tipo RESP desconhecido ${type}`);
  }

  private encode(args: string[]): Buffer {
    let out = `*${args.length}\r\n`;
    for (const a of args) {
      const b = Buffer.from(a, "utf8");
      out += `$${b.length}\r\n${a}\r\n`;
    }
    return Buffer.from(out, "utf8");
  }

  command(...args: string[]): Promise<unknown> {
    const run = async (): Promise<unknown> => {
      const socket = await this.ensureConnected();
      return new Promise((resolve, reject) => {
        this.pending.push({ resolve, reject });
        socket.write(this.encode(args), (err) => {
          if (err) {
            this.pending.pop();
            reject(err);
          }
        });
      });
    };
    const p = this.chain.then(run, run);
    this.chain = p.then(
      () => undefined,
      () => undefined,
    );
    return p;
  }

  async ping(): Promise<string> {
    const res = await this.command("PING");
    return String(res);
  }

  async close(): Promise<void> {
    this.closed = true;
    this.socket?.destroy();
    this.socket = null;
  }
}

export class RedisRateLimitBackend implements RateLimitBackend {
  readonly name = "redis";
  private client: RespRedisClient;

  constructor(opts?: { host?: string; port?: number; prefix?: string; client?: RespRedisClient }) {
    this.client = opts?.client ?? new RespRedisClient(opts?.host ?? "127.0.0.1", opts?.port ?? 6387);
    this.prefix = opts?.prefix ?? "bgo:ratelimit:";
  }

  private prefix: string;

  async increment(key: string, windowMs: number): Promise<number> {
    const full = `${this.prefix}${key}`;
    const count = (await this.client.command("INCR", full)) as number;
    if (count === 1) {
      await this.client.command("PEXPIRE", full, String(windowMs));
    }
    return count;
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}

/**
 * Limiter central. `backend` é o contador compartilhado (Redis em produção,
 * memória em testes/fallback). Em falha do Redis, degrada para memória e
 * sinaliza no resultado — nunca bloqueia a API por falha do contador.
 */
export class CentralRateLimiter {
  private fallback = new MemoryRateLimitBackend();
  private lastBackendError: string | null = null;

  constructor(private backend: RateLimitBackend = new MemoryRateLimitBackend()) {}

  get backendName(): string {
    return this.backend.name;
  }

  get lastError(): string | null {
    return this.lastBackendError;
  }

  async check(policyKey: string, subject: string): Promise<RateLimitCheck> {
    const policy = CENTRAL_RATE_LIMIT_POLICIES[policyKey];
    if (!policy) throw new Error(`política de rate-limit desconhecida: ${policyKey}`);
    const key = `${policy.key}:${subject}`;
    let count: number;
    let backend = this.backend.name;
    try {
      count = await this.backend.increment(key, policy.windowMs);
      this.lastBackendError = null;
    } catch (err) {
      this.lastBackendError = err instanceof Error ? err.message : String(err);
      count = await this.fallback.increment(key, policy.windowMs);
      backend = "memory-fallback";
    }
    const allowed = count <= policy.limit;
    return { allowed, limit: policy.limit, remaining: Math.max(0, policy.limit - count), count, backend, policy: policyKey };
  }

  async close(): Promise<void> {
    await this.backend.close?.();
  }
}
