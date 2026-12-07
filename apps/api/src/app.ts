import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import os from "node:os";
import { randomUUID } from "node:crypto";
import {
  CaptureFormInput,
  CreateLeadInput,
  LoginInput,
  ApprovalDecisionInput,
  type LeadStatus,
  type OpportunityPriority,
  type OpportunityStage,
  type Channel,
  type CommercialIcpProfile,
  type CommunicationDispatchStatus,
  type CommercialOfferItem,
  type OfferCategory,
  type OfferItemStatus,
} from "@bgo/contracts";
import { activeAgents, getPersona, layerCounts, listAgents, loadCatalog, evaluatePolicy, isPolicyDenialReason } from "@bgo/agents";
// ABS05 — Ondas 23–27: CNPJ, claims/templates, enriquecimento, canais dry-run,
// rate limiting centralizado, identidade de jobs, observabilidade.
import {
  CNPJ_SOURCE_REGISTRY,
  filterAndDedupCnpjRows,
  type CnpjServerFilter,
  ClaimsLibrary,
  MemoryClaimsLibraryStore,
  diffTemplateVersions,
  verifyDomain,
  dossierCompleteness,
  buildConfidenceMap,
  exportDossierWithConfidence,
  DOSSIER_COMPLETENESS_FIELDS,
  SupervisedChannels,
  MemoryChannelsStore,
  CentralRateLimiter,
  MemoryRateLimitBackend,
  CENTRAL_RATE_LIMIT_POLICIES,
  type RateLimitBackend,
  type ClaimsLibraryStorePort,
  type ChannelsStorePort,
  envelopeJobIdentity,
  OpsMetrics,
  buildOpsDashboard,
  evaluateAlerts,
  resolveWorkerPoolConfig,
  validateWorkerPoolConfig,
  type QueueSnapshot,
} from "@bgo/commercial";
import {
  decideApproval,
  runDemoFlow,
  runOpportunityMission,
  scoreLead,
  captureLead,
  login as authLogin,
  logout as authLogout,
  resolveSession,
  sha256,
  OFFER_CLAIMS,
  ICP_HYPOTHESIS,
  approvedClaimIds,
  importCompaniesCsv,
  MemoryCompanyStore,
  MemoryCostStore,
  MemoryOpportunityStore,
  MemoryIcpStore,
  MemoryCommunicationSandboxStore,
  MemoryOfferCatalogStore,
  MemoryOpportunityMemoryStore,
  type OpportunityMemoryStorePort,
  MemoryCadenceStore,
  MemoryTimelineStore,
  MemoryConsentStore,
  MemoryRetentionStore,
  MemoryPurgeStore,
  nextAllowedTime,
  buildWeeklyCadenceReport,
  buildSubjectExport,
  anonymizeLeadPatch,
  validateCorrectionPatch,
  purgeExpired,
  requireConsentForChannel,
  CONSENT_CHANNELS,
  // ABS04 (Onda 21/22): analytics + RBAC + config por workspace.
  buildFunnel,
  reconcileFunnel,
  buildCohorts,
  buildStageTimes,
  buildExecutiveCsv,
  normalizeRole,
  canMutate,
  canManageWorkspace,
  isAuditorAllowedMutation,
  MUTATION_METHODS,
  validateWorkspaceConfig,
  applyWorkspaceConfigUpdate,
  defaultWorkspaceConfig,
  MemoryWorkspaceConfigStore,
  type WorkspaceConfigStorePort,
  type CadenceQueuePort,
  type CadenceStorePort,
  type TimelineStorePort,
  type ConsentStorePort,
  type ConsentChannel,
  type RetentionStorePort,
  type RetentionDataType,
  type PurgeStorePort,
  Store,
  type StateBackupEnvelope,
  DEFAULT_COMMERCIAL_ICP_PROFILE,
  compareIcpEvaluation,
  dispatchSandboxMessage,
  validateDraftClaims,
  evaluateCommercialReadiness,
  buildConsolidatedDossier,
  onboardVoluntaryLead,
  getPilotMetrics,
  type IcpStorePort,
  type CommunicationSandboxStorePort,
  type OfferCatalogStorePort,
  OPPORTUNITY_STAGE_LABELS,
  OPPORTUNITY_TRANSITIONS,
  assertOpportunityTransition,
  checkPriorityRule,
  maxPriorityForScore,
  CostLedger,
  companiesToCsv,
  type CompanyReviewDecision,
  type CompanyReviewStatus,
  type CompanyStorePort,
  type CostStorePort,
  type OpportunityStorePort,
  type StorePort,
  OutboxPublisher,
  type OutboxEvent,
  isMissionJobType,
  validateMissionPayload,
  type MissionJobType,
  type MissionQueuePort,
} from "@bgo/commercial";
import { eventBus, recordAudit, snapshot as metricsSnapshot, incr } from "@bgo/observability";
import { aiGateway, meridianDiagnose, agentTask, type AgentTaskId } from "@bgo/ai";
import { MemoryEmbeddingCache, embeddingCacheKey, EMBEDDING_MODEL, type EmbeddingCacheStore } from "@bgo/ai";
import { deriveVisualState } from "@bgo/ui";

export interface AppContext {
  store: StorePort;
  /** true somente quando BGO_DEV_AUTH=1 — habilita headers x-bgo-* legados. */
  devAuth?: boolean;
  /** modo de persistência para health/telemetria honesta */
  persistence?: "memory" | "postgres";
  /** Onda 10 — central Scout e ledger de custos (default: memória). */
  companies?: CompanyStorePort;
  costStore?: CostStorePort;
  costLimits?: { dailyUnits?: number; monthlyUnits?: number };
  /** Onda 11 — store de oportunidades comerciais (default: memória). */
  opportunities?: OpportunityStorePort;
  /** Onda 12 — ICP dinâmico, sandbox de comunicação e catálogo de oferta */
  icpStore?: IcpStorePort;
  sandboxStore?: CommunicationSandboxStorePort;
  offerCatalog?: OfferCatalogStorePort;
  /** Onda 28 (ABS02) — memória comercial por oportunidade (default: memória). */
  memoryStore?: OpportunityMemoryStorePort;
  /** Onda 19 (ABS03) — cadência supervisionada (default: memória). */
  cadenceStore?: CadenceStorePort;
  /** Onda 20 (ABS03) — timeline de relacionamento (default: memória). */
  timelineStore?: TimelineStorePort;
  /** Onda 20 (ABS03) — consentimento por canal (default: memória). */
  consentStore?: ConsentStorePort;
  /** Onda 20 (ABS03) — retenção configurável (default: memória). */
  retentionStore?: RetentionStorePort;
  /** Onda 20 (ABS03) — registro de purges auditados (default: memória). */
  purgeStore?: PurgeStorePort;
  /** Onda 22 (ABS04) — config por workspace: ICP, tarifas, providers, orçamentos (default: memória). */
  workspaceConfigStore?: WorkspaceConfigStorePort;
  /** Onda 24 (ABS05) — biblioteca de claims/templates (default: memória). */
  claimsStore?: ClaimsLibraryStorePort;
  /** Onda 26 (ABS05) — canais supervisionados dry-run (default: memória). */
  channelsStore?: ChannelsStorePort;
  /** ABS05-T05 — backend do rate limiting centralizado (default: memória). */
  rateLimitBackend?: RateLimitBackend;
  /** ABS05-T05 — limiter central já construído (prevalece sobre rateLimitBackend). */
  rateLimiter?: CentralRateLimiter;
  /** Onda 27 parcial (ABS05-T06) — métricas de observabilidade (default: memória). */
  opsMetrics?: OpsMetrics;
  /** Onda 17/20 — cache de embeddings (default: memória; LGPD o inclui na exportação). */
  embeddingCache?: EmbeddingCacheStore;
  /** Onda 19 (ABS03) — fila BullMQ de follow-ups (produtor). Sem ela, /schedule responde 503 honesto. */
  cadenceQueue?: CadenceQueuePort;
  /** NEXUS N10 — fila de missões (produtor). Sem ela, /api/missions/enqueue responde 503 honesto. */
  queue?: MissionQueuePort;
  /** NEXUS N11 — instante de boot (uptime em /api/ops/health). */
  startedAt?: number;
}

interface Actor {
  id: string;
  role: string;
  via: "session" | "dev-header";
}

/** ABS05-T05 — o limiter por instância foi substituído pelo CentralRateLimiter
 * (política única em CENTRAL_RATE_LIMIT_POLICIES; contador compartilhado via
 * backend — Redis 6387 em produção, memória em testes/fallback). */

/** Segunda-feira (UTC) da semana que contém `date`. */
export function mondayOfWeek(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const diff = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  return d;
}

export function buildApp(ctx: AppContext): FastifyInstance {
  const { store } = ctx;
  const devAuth = ctx.devAuth === true;
  const companies = ctx.companies ?? new MemoryCompanyStore();
  const opportunities = ctx.opportunities ?? new MemoryOpportunityStore(companies, store.workspace.id);
  const icpStore = ctx.icpStore ?? new MemoryIcpStore();
  const sandboxStore = ctx.sandboxStore ?? new MemoryCommunicationSandboxStore();
  const offerCatalog = ctx.offerCatalog ?? new MemoryOfferCatalogStore();
  /** Onda 28 (ABS02): memória comercial em memória por padrão. */
  const memoryStore = ctx.memoryStore ?? new MemoryOpportunityMemoryStore();
  /** Onda 19/20 (ABS03): cadência, timeline, consentimento, retenção, purge e embeddings. */
  const cadenceStore = ctx.cadenceStore ?? new MemoryCadenceStore();
  const timelineStore = ctx.timelineStore ?? new MemoryTimelineStore();
  const consentStore = ctx.consentStore ?? new MemoryConsentStore();
  const retentionStore = ctx.retentionStore ?? new MemoryRetentionStore();
  const purgeStore = ctx.purgeStore ?? new MemoryPurgeStore();
  /** Onda 22 (ABS04): config por workspace em memória por padrão. */
  const workspaceConfigStore = ctx.workspaceConfigStore ?? new MemoryWorkspaceConfigStore();
  /** ABS05: biblioteca de claims/templates, canais dry-run, limiter central, métricas. */
  const claimsLibrary = new ClaimsLibrary(ctx.claimsStore ?? new MemoryClaimsLibraryStore());
  const channels = new SupervisedChannels(ctx.channelsStore ?? new MemoryChannelsStore());
  const centralLimiter = ctx.rateLimiter ?? new CentralRateLimiter(ctx.rateLimitBackend ?? new MemoryRateLimitBackend());
  const opsMetrics = ctx.opsMetrics ?? new OpsMetrics();
  const embeddingCache = ctx.embeddingCache ?? new MemoryEmbeddingCache();
  const wsId = store.workspace.id;

  /** Oportunidades de um lead (o port não filtra por leadId — filtra aqui). */
  async function opportunitiesOfLead(leadId: string) {
    const page = await opportunities.listOpportunities({ pageSize: 1000 });
    return page.items.filter((o) => o.leadId === leadId);
  }

  /** Entradas do cache de embeddings associadas ao titular (chave = hash do texto dele). */
  async function subjectEmbeddingEntries(
    lead: { name?: string | undefined; company?: string | undefined; interest?: string | undefined },
    opps: { justification: string }[],
    memories: { interactions: { text: string }[] }[],
  ): Promise<{ key: string; model: string }[]> {
    const texts = [
      lead.name,
      lead.company,
      lead.interest,
      ...opps.map((o) => o.justification),
      ...memories.flatMap((m) => m.interactions.map((i) => i.text)),
    ].filter((t): t is string => typeof t === "string" && t.trim().length > 0);
    const out: { key: string; model: string }[] = [];
    for (const text of new Set(texts)) {
      const key = embeddingCacheKey(text);
      if (await embeddingCache.has(key)) out.push({ key, model: EMBEDDING_MODEL });
    }
    return out;
  }
  const costs = new CostLedger(ctx.costStore ?? new MemoryCostStore(), ctx.costLimits ?? {});
  // Ledger de custos alimentado pelo gateway — fire-and-forget, nunca quebra inferência.
  aiGateway.usageSink = (rec) => {
    void costs
      .record({
        ...(rec.missionId !== undefined ? { missionId: rec.missionId } : {}),
        agentId: rec.agentId,
        provider: rec.provider,
        model: rec.model,
        ...(rec.promptKey !== undefined ? { promptKey: rec.promptKey } : {}),
        ...(rec.promptVersion !== undefined ? { promptVersion: rec.promptVersion } : {}),
        simulated: rec.simulated,
        tokensIn: rec.tokensIn,
        tokensOut: rec.tokensOut,
        costUnits: rec.costUnits,
        durationMs: rec.durationMs,
        status: rec.status,
        ...(rec.error !== undefined ? { error: rec.error } : {}),
        ...(rec.correlationId !== undefined ? { correlationId: rec.correlationId } : {}),
      })
      .catch(() => undefined);
  };
  const app = Fastify({ logger: false });
  void app.register(cookie);

  async function audit(
    actor: string,
    action: string,
    entity: string,
    entityId: string,
    correlationId: string,
    outcome: "allowed" | "denied" | "info",
    payload?: Record<string, unknown>,
  ) {
    const ev = recordAudit({
      actor,
      action,
      entity,
      entityId,
      workspaceId: store.workspace.slug,
      correlationId,
      outcome,
      ...(payload !== undefined ? { payload } : {}),
      publishEvent: false,
    });
    await store.appendAudit(ev);
    return ev;
  }

  function publish(
    eventType: Parameters<typeof eventBus.publish>[0]["eventType"],
    correlationId: string,
    payload: Record<string, unknown>,
    extra?: { missionId?: string; agentId?: string },
  ) {
    const event = eventBus.publish({
      eventType,
      workspaceId: store.workspace.slug,
      correlationId,
      payload,
      ...(extra?.missionId !== undefined ? { missionId: extra.missionId } : {}),
      ...(extra?.agentId !== undefined ? { agentId: extra.agentId } : {}),
    });
    // persistência do evento no outbox quando há store persistente
    const p = store as StorePort & { persistEvent?: (e: typeof event) => Promise<void> };
    if (typeof p.persistEvent === "function") {
      void p.persistEvent(event).catch(() => undefined);
    }
    return event;
  }

  // ---------- autenticação ----------
  function sessionToken(req: FastifyRequest): string | undefined {
    const auth = req.headers.authorization;
    if (auth?.startsWith("Bearer ")) return auth.slice(7);
    const cookie = req.headers.cookie;
    const m = cookie?.match(/(?:^|;\s*)bgo_session=([^;]+)/);
    return m?.[1] ? decodeURIComponent(m[1]) : undefined;
  }

  async function actorOf(req: FastifyRequest): Promise<Actor | null> {
    const token = sessionToken(req);
    if (token) {
      const resolved = await resolveSession(store, sha256(token));
      if (resolved) {
        return { id: `user:${resolved.user.id}`, role: resolved.user.role, via: "session" };
      }
    }
    if (devAuth) {
      const id = (req.headers["x-bgo-user"] as string) ?? "user_approver";
      // ABS04 (Onda 22): aceita os aliases da Onda 22 (admin → owner,
      // reviewer → approver) e normaliza para o papel canônico persistido.
      const rawRole = (req.headers["x-bgo-role"] as string) ?? "approver";
      const role = normalizeRole(rawRole) ?? rawRole;
      return { id, role, via: "dev-header" };
    }
    return null;
  }

  async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<Actor | null> {
    const actor = await actorOf(req);
    if (!actor) {
      await reply.code(401).send({ error: "autenticação necessária" });
      return null;
    }
    return actor;
  }

  // ---------- guarda global de RBAC + auditoria de mutações (Onda 22, ABS04) ----------
  // Auditor é READ-ONLY: qualquer POST/PUT/PATCH/DELETE de um ator auditor é
  // 403 aqui, antes de qualquer rota — inclusive rotas que ainda não tinham
  // verificação própria. As verificações por rota continuam valendo (piso).
  // Exceção: login/logout (o auditor precisa autenticar e sair).
  // Toda mutação autenticada também gera um AuditEvent de transporte
  // (`http.<método> <rota>`) com o usuário — complemento da auditoria de
  // negócio que as rotas já emitem; nunca substitui.
  app.addHook("preHandler", async (req, reply) => {
    const method = req.method.toUpperCase();
    if (!(MUTATION_METHODS as readonly string[]).includes(method)) return;
    const actor = await actorOf(req);
    (req as unknown as { bgoActor: Actor | undefined }).bgoActor = actor ?? undefined;
    if (!actor) return; // sem ator, a rota decide (401 ou rota pública)
    if (!canMutate(actor.role)) {
      const path = (req.routeOptions?.url ?? req.url.split("?")[0] ?? "").split("?")[0]!;
      if (isAuditorAllowedMutation(path)) return;
      await audit(actor.id, `http.${method.toLowerCase()} ${path}`, "HttpMutation", path, randomUUID(), "denied", {
        role: actor.role,
        method,
      });
      await reply.code(403).send({ error: "role auditor é read-only e não pode executar mutações" });
      return;
    }
  });

  app.addHook("onResponse", async (req, reply) => {
    const method = req.method.toUpperCase();
    if (!(MUTATION_METHODS as readonly string[]).includes(method)) return;
    const actor = (req as unknown as { bgoActor: Actor | undefined }).bgoActor;
    if (!actor) return;
    const path = (req.routeOptions?.url ?? req.url.split("?")[0] ?? "").split("?")[0]!;
    if (isAuditorAllowedMutation(path)) return;
    const status = reply.statusCode ?? 0;
    await audit(
      actor.id,
      `http.${method.toLowerCase()} ${path}`,
      "HttpMutation",
      path,
      randomUUID(),
      status < 400 ? "allowed" : "denied",
      { role: actor.role, method, statusCode: status },
    ).catch(() => undefined);
  });

  // ---------- rotas públicas ----------
  // GENESIS G02: health honesto — antes retornava mode:"mock"/simulated:true
  // FIXOS mesmo com Postgres/provedor real. Agora `mode` reflete a
  // persistência efetiva, `aiMode` o modo do gateway de IA e `simulated` é
  // true quando a IA está simulada (modo real exige as 3 variáveis de ambiente).
  // Em modo memória + IA simulada (padrão de dev/teste) o retorno continua
  // { mode: "mock", simulated: true } — ver tests/api/api.test.ts.
  app.get("/api/health", async () => {
    const ai = aiGateway.status();
    return {
      ok: true,
      mode: ctx.persistence === "postgres" ? "postgres" : "mock",
      aiMode: ai.mode,
      simulated: ai.mode !== "real",
      persistence: ctx.persistence ?? "memory",
      workspace: store.workspace.slug,
      time: new Date().toISOString(),
    };
  });

  // ---------- backup / restore do estado in-memory (GENESIS G03) ----------
  // Só em modo memória (persistence === "memory") e só para owner: o envelope
  // é o de Store.exportState/importState (formato versionado + SHA-256).
  // Em modo Postgres o backup é feito por scripts/bgo-backup.mjs (PGlite) ou
  // pg_dump — estas rotas recusam com 409 para não sugerir cobertura falsa.
  // O restore exige { envelope, confirm: true } e é auditado (allowed/denied).
  app.post("/api/admin/backup", async (req, reply) => {
    const act = await requireAuth(req, reply);
    if (!act) return;
    if (act.role !== "owner") {
      await audit(act.id, "admin.backup", "StateBackup", "n/a", randomUUID(), "denied", { role: act.role });
      return reply.code(403).send({ error: "backup exige papel owner" });
    }
    if (ctx.persistence !== "memory" || !(store instanceof Store)) {
      return reply.code(409).send({ error: "backup de estado in-memory só em modo memória; em Postgres use scripts/bgo-backup.mjs" });
    }
    const envelope = store.exportState();
    await audit(act.id, "admin.backup", "StateBackup", envelope.sha256.slice(0, 12), randomUUID(), "allowed", { sha256: envelope.sha256.slice(0, 12) });
    return { envelope };
  });

  app.post("/api/admin/restore", async (req, reply) => {
    const act = await requireAuth(req, reply);
    if (!act) return;
    if (act.role !== "owner") {
      await audit(act.id, "admin.restore", "StateBackup", "n/a", randomUUID(), "denied", { role: act.role });
      return reply.code(403).send({ error: "restore exige papel owner" });
    }
    if (ctx.persistence !== "memory" || !(store instanceof Store)) {
      return reply.code(409).send({ error: "restore de estado in-memory só em modo memória; em Postgres use scripts/bgo-backup.mjs" });
    }
    const body = (req.body ?? {}) as { envelope?: StateBackupEnvelope; confirm?: boolean };
    if (body.confirm !== true || !body.envelope) {
      await audit(act.id, "admin.restore", "StateBackup", "n/a", randomUUID(), "denied", { reason: "confirm ausente" });
      return reply.code(400).send({ error: "restore exige { envelope, confirm: true }" });
    }
    try {
      const summary = store.importState(body.envelope);
      await audit(act.id, "admin.restore", "StateBackup", body.envelope.sha256.slice(0, 12), randomUUID(), "allowed", { ...summary });
      return { restored: summary };
    } catch (e) {
      await audit(act.id, "admin.restore", "StateBackup", "n/a", randomUUID(), "denied", { reason: (e as Error).message });
      return reply.code(409).send({ error: (e as Error).message });
    }
  });

  app.post("/api/auth/login", async (req, reply) => {
    const ip = req.ip;
    if (!(await centralLimiter.check("login", ip)).allowed) {
      return reply.code(429).send({ error: "muitas tentativas — aguarde alguns minutos" });
    }
    const parsed = LoginInput.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "e-mail ou senha inválidos" });
    const result = await authLogin(store, parsed.data.email, parsed.data.password);
    const correlationId = randomUUID();
    await audit(
      `login:${parsed.data.email}`,
      "auth.login",
      "AuthSession",
      result.ok ? "ok" : "denied",
      correlationId,
      result.ok ? "allowed" : "denied",
    );
    if (!result.ok || !result.sessionToken || !result.user) {
      return reply.code(401).send({ error: "credenciais inválidas" });
    }
    reply.setCookie("bgo_session", result.sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 12 * 3600,
    });
    return {
      token: result.sessionToken,
      user: result.user,
      expiresIn: 12 * 3600,
    };
  });

  app.post("/api/auth/logout", async (req, reply) => {
    const token = sessionToken(req);
    if (token) await authLogout(store, sha256(token));
    reply.clearCookie("bgo_session", { path: "/" });
    return { ok: true };
  });

  app.get("/api/auth/me", async (req, reply) => {
    const actor = await actorOf(req);
    if (!actor || actor.via !== "session") {
      const token = sessionToken(req);
      if (!token) return reply.code(401).send({ error: "sem sessão" });
      const resolved = await resolveSession(store, sha256(token));
      if (!resolved) return reply.code(401).send({ error: "sessão inválida" });
      return { user: { id: resolved.user.id, email: resolved.user.email, name: resolved.user.name, role: resolved.user.role }, expiresAt: resolved.session.expiresAt };
    }
    const userId = actor.id.replace("user:", "");
    const user = await store.getUser(userId);
    if (!user) return reply.code(401).send({ error: "usuário inexistente" });
    return { user: { id: user.id, email: user.email, name: user.name, role: user.role } };
  });

  // ---------- captação pública controlada ----------
  app.post("/api/capture", async (req, reply) => {
    const ip = req.ip;
    if (!(await centralLimiter.check("capture", ip)).allowed) {
      return reply.code(429).send({ error: "limite de envios atingido — tente mais tarde" });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    // honeypot: bots preenchem campo invisível
    if (typeof body.website === "string" && body.website.length > 0) {
      return reply.code(202).send({ ok: true, message: "Recebido." });
    }
    const parsed = CaptureFormInput.safeParse(body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "dados inválidos", issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
    }
    const correlationId = randomUUID();
    const result = await captureLead(store, parsed.data, "capture:public-form");
    await audit(
      "capture:public-form",
      result.duplicate ? "lead.capture.duplicate" : "lead.capture",
      "Lead",
      result.leadId,
      correlationId,
      "allowed",
      { source: parsed.data.source, synthetic: false, duplicate: result.duplicate },
    );
    publish("lead.created.v1", correlationId, {
      leadId: result.leadId,
      source: parsed.data.source,
      synthetic: false,
      status: result.status,
    });
    return reply.code(result.duplicate ? 200 : 201).send(result);
  });

  // ================= rotas autenticadas =================
  app.addHook("preHandler", async (req, reply) => {
    const url = req.url.split("?")[0] ?? "";
    const publicPaths = ["/api/health", "/api/auth/login", "/api/auth/logout", "/api/capture"];
    if (!url.startsWith("/api/") || publicPaths.includes(url)) return;
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    (req as FastifyRequest & { actor?: Actor }).actor = actor;
  });

  function actor(req: FastifyRequest): Actor {
    return (req as FastifyRequest & { actor: Actor }).actor;
  }

  // ---- Catálogo 29 ----
  app.get("/api/catalog", async () => {
    const c = loadCatalog();
    return { meta: c.meta, layerCounts: layerCounts(), personas: c.personas, agents: c.agents };
  });

  app.get("/api/catalog/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const persona = getPersona(id);
    const agent = listAgents().find((a) => a.agentId === id);
    if (!persona && !agent) return reply.code(404).send({ error: "persona não encontrada" });
    return { persona: persona ?? null, agent: agent ?? null };
  });

  // ---- Agents ----
  app.get("/api/agents", async () => {
    const [runs, pendingApprovals] = await Promise.all([store.listRuns(), store.listApprovals("pending")]);
    return activeAgents().map((a) => {
      const latest = runs.filter((r) => r.agentId === a.agentId).at(-1);
      const awaiting = pendingApprovals.some((ap) => String(ap.requestedBy).includes(a.agentId));
      // NEXUS N09/O-02: run falho por negação de política (ex.: Beacon com
      // channel.send negado no fluxo demo) NÃO é erro do agente — o visual
      // vira "blocked" e o motivo fica exposto; lastRunStatus segue "failed".
      const policyBlocked = latest?.status === "failed" && isPolicyDenialReason(latest?.error);
      return {
        ...a,
        visual: deriveVisualState(latest?.status, { awaitingApproval: awaiting, simulated: true, policyBlocked }),
        lastRunId: latest?.id ?? null,
        lastRunStatus: latest?.status ?? null,
        lastRunError: latest?.error ?? null,
        lastRunPolicyBlocked: policyBlocked,
      };
    });
  });

  // ---- Leads ----
  app.get("/api/leads", async () => store.listLeads());

  app.post("/api/leads", async (req, reply) => {
    const parsed = CreateLeadInput.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.message });
    const lead = await store.createLead(parsed.data, actor(req).id);
    const correlationId = randomUUID();
    publish("lead.created.v1", correlationId, {
      leadId: lead.id, source: lead.source, synthetic: lead.synthetic, status: lead.status,
    });
    await audit(actor(req).id, "lead.create", "Lead", lead.id, correlationId, "allowed",
      { synthetic: lead.synthetic, source: lead.source });
    return reply.code(201).send(lead);
  });

  app.get("/api/leads/:id", async (req, reply) => {
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    return lead;
  });

  app.post("/api/leads/:id/transition", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { to } = req.body as { to: LeadStatus };
    const before = await store.getLead(id);
    if (!before) return reply.code(404).send({ error: "lead não encontrado" });
    const from = before.status;
    try {
      const lead = await store.transitionLead(id, to, actor(req).id);
      const correlationId = randomUUID();
      publish("lead.status_changed.v1", correlationId, { leadId: lead.id, from, to: lead.status });
      await audit(actor(req).id, "lead.transition", "Lead", lead.id, correlationId, "allowed", { from, to: lead.status });
      return lead;
    } catch (e) {
      return reply.code(409).send({ error: (e as Error).message });
    }
  });

  app.post("/api/leads/:id/score", async (req, reply) => {
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    const decision = evaluatePolicy({
      agentId: "meridian", tool: "lead.score", action: "apply_rubric",
      context: { hasApproval: false, channelAllowed: false, optInVerified: false, claimApproved: true, selfApproval: false, crossTenant: false },
    });
    if (!decision.allowed) return reply.code(403).send({ error: decision.reason });
    return scoreLead(lead);
  });

  // ---- Missões / Tasks / Runs ----
  app.get("/api/missions", async () => {
    const missions = await store.listMissions();
    return Promise.all(missions.map(async (m) => ({
      ...m,
      tasks: await store.listTasks(m.id),
      runs: await store.listRuns(m.id),
      assignments: await store.listAssignments(m.id),
    })));
  });

  app.get("/api/missions/:id", async (req, reply) => {
    const m = await store.getMission((req.params as { id: string }).id);
    if (!m) return reply.code(404).send({ error: "missão não encontrada" });
    const runs = await store.listRuns(m.id);
    return {
      ...m,
      tasks: await store.listTasks(m.id),
      runs: await Promise.all(runs.map(async (r) => ({ ...r, steps: await store.listSteps(r.id) }))),
      assignments: await store.listAssignments(m.id),
      approvals: (await store.listApprovals()).filter((a) => a.missionId === m.id),
    };
  });

  // ---- NEXUS N10 — enfileiramento real de missões (GAP CENTRAL B6) ----
  // Antes do NEXUS a API só executava missões de forma síncrona; agora ela
  // produz jobs (BullMQ persistente quando há fila configurada) e o worker
  // consome os tipos reais. Sem fila: 503 honesto, sem fingir enfileiramento.
  app.post("/api/missions/enqueue", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    if (actor.role === "auditor") {
      return reply.code(403).send({ error: "role auditor não pode enfileirar missões" });
    }
    const queue = ctx.queue;
    if (!queue) {
      return reply.code(503).send({
        error: "fila de missões não configurada (BGO_REDIS_URL/BGO_REDIS_EMBEDDED ausentes) — use /api/demo/run síncrono",
        queueConfigured: false,
      });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const type = body.type;
    if (!isMissionJobType(type)) {
      return reply.code(400).send({ error: "type deve ser um de: demo-flow, opportunity-mission, scout-import, agent-task, outreach-dispatch, noop" });
    }
    const payload = (body.payload ?? {}) as Record<string, unknown>;
    const check = validateMissionPayload(type as MissionJobType, payload);
    if (!check.ok) return reply.code(400).send({ error: check.error });
    // ABS05-T05: rate-limit centralizado de enfileiramento por ator.
    if (!(await centralLimiter.check("mission-enqueue", actor.id)).allowed) {
      return reply.code(429).send({ error: "limite de enfileiramento de missões por hora atingido" });
    }
    const correlationId =
      typeof payload.correlationId === "string" && payload.correlationId ? payload.correlationId : randomUUID();
    const idempotencyKey =
      typeof body.idempotencyKey === "string" && body.idempotencyKey
        ? body.idempotencyKey
        : `${type as string}:${correlationId}`;
    const delayMs = typeof body.delayMs === "number" && body.delayMs > 0 ? Math.floor(body.delayMs) : undefined;
    // ABS05-T05: identidade do job carimbada na origem, a partir da sessão
    // do ator — nunca do corpo da requisição. O worker rejeita sem ela.
    const enveloped = envelopeJobIdentity({ ...payload, correlationId }, { userId: actor.id, workspaceId: wsId, correlationId });
    const result = await queue.enqueue(type as MissionJobType, enveloped, {
      idempotencyKey,
      ...(delayMs !== undefined ? { delayMs } : {}),
      correlationId,
    });
    await audit(actor.id, "mission.enqueue", "Mission", result.id, correlationId, "allowed", {
      type, deduplicated: result.deduplicated, queueBackend: queue.backend,
    });
    return reply.code(202).send({
      jobId: result.id,
      type,
      deduplicated: result.deduplicated,
      correlationId,
      queueBackend: queue.backend,
      status: "queued",
    });
  });

  // ---- NEXUS N10/N11 — status da fila + heartbeat do worker ----
  app.get("/api/queue/status", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const queue = ctx.queue;
    if (!queue) {
      return {
        configured: false,
        backend: null,
        counts: null,
        heartbeat: null,
        note: "fila não configurada — worker em modo LocalQueue isolado (sem persistência entre restarts)",
      };
    }
    const [counts, heartbeat] = await Promise.all([queue.counts(), queue.readHeartbeat()]);
    const heartbeatAgeSec = heartbeat ? Math.max(0, Math.floor((Date.now() - new Date(heartbeat.at).getTime()) / 1000)) : null;
    return {
      configured: true,
      backend: queue.backend,
      counts,
      heartbeat,
      heartbeatAgeSec,
      workerAlive: heartbeat !== null && heartbeatAgeSec !== null && heartbeatAgeSec <= 30,
    };
  });

  // ---- Central de Aprovações (Onda 11 / Fase 05) ----
  app.get("/api/approvals", async (req) => {
    const q = req.query as { status?: string; action?: string };
    const status = q.status as "pending" | "approved" | "rejected" | "expired" | undefined;
    const list = await store.listApprovals(status);
    if (q.action) return list.filter((a) => a.action === q.action);
    return list;
  });

  const SUPERVISED_ACTIONS = new Set([
    "company.promote_opportunity",
    "opportunity.sensitive_change",
    "draft.approve_review",
    "external.activity_request",
    "opportunity.priority_override",
    "budget.limit_override",
    // Onda 12: ICP Dinâmico, Comunicação e Oferta
    "icp.activate",
    "offer.approve",
    "communication.draft_review",
    // Onda 13: Piloto Supervisionado e Ficha Consolidada
    "dossier.approve_preparation",
    "commercial.outreach_dispatch",
  ]);

  app.post("/api/approvals/request", async (req, reply) => {
    const act = actor(req);
    if (act.role === "auditor") {
      return reply.code(403).send({ error: "role auditor não pode solicitar ações operacionais" });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";
    if (!SUPERVISED_ACTIONS.has(action)) {
      return reply.code(400).send({
        error: `action inválida; permitidas: ${[...SUPERVISED_ACTIONS].join(", ")}`,
      });
    }
    const scope = typeof body.scope === "string" && body.scope.trim() ? body.scope.trim().slice(0, 200) : `custom:${action}`;
    const missionId = typeof body.missionId === "string" && body.missionId ? body.missionId : "mission_supervision";
    const reason =
      typeof body.reason === "string" && body.reason.trim()
        ? body.reason.trim().slice(0, 500)
        : `Solicitação supervisionada (${action}) na Central de Aprovações`;
    const preview = typeof body.preview === "object" && body.preview !== null ? (body.preview as Record<string, unknown>) : {};
    const correlationId = randomUUID();
    const approval = await store.createApproval({
      missionId,
      requestedBy: act.id,
      approverRole: "approver",
      action,
      scope,
      reason,
      correlationId,
      preview: { ...preview, correlationId, requestedAt: new Date().toISOString() },
    });
    await audit(act.id, "approval.requested", "ApprovalRequest", approval.id, correlationId, "allowed", {
      action,
      scope,
    });
    publish("approval.requested.v1", correlationId, {
      approvalId: approval.id,
      action,
      scope,
      requestedBy: act.id,
    }, { missionId, agentId: "pledge" });
    return reply.code(201).send(approval);
  });

  // GENESIS G02: as duas rotas de decisão eram handlers duplicados byte a
  // byte. Handler único; `/decide` é alias de compatibilidade de `/decision`
  // (usado por tests/api/onda12.test.ts). Semântica idêntica, sem divergência.
  const decideApprovalRoute = async (req: FastifyRequest, reply: FastifyReply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "approver") {
      return reply.code(403).send({ error: "role insuficiente para decidir aprovação" });
    }
    const parsed = ApprovalDecisionInput.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.message });
    if (parsed.data.decision === "rejected" && !parsed.data.reason) {
      return reply.code(400).send({ error: "rejeição exige motivo" });
    }
    try {
      const result = await decideApproval(
        store,
        (req.params as { id: string }).id,
        parsed.data.decision,
        act.id,
        parsed.data.reason,
        { opportunities, companies, icpStore, offerCatalog },
      );
      return result;
    } catch (e) {
      return reply.code(409).send({ error: (e as Error).message });
    }
  };

  app.post("/api/approvals/:id/decision", decideApprovalRoute);
  app.post("/api/approvals/:id/decide", decideApprovalRoute);

  // ---- Drafts ----
  app.get("/api/drafts", async () => store.listDrafts());

  // ---- Oferta / ICP (Legado preservado) ----
  app.get("/api/offer", async () => ({ version: "offer-v1", claims: OFFER_CLAIMS }));
  app.get("/api/icp", async () => ICP_HYPOTHESIS);

  // =========================================================================
  // Onda 12 / Fase 02: ICP Comercial Dinâmico e Versionado
  // =========================================================================
  app.get("/api/icp/profiles", async (req) => {
    const q = req.query as { status?: string };
    const list = await icpStore.listProfiles(store.workspace.id, q.status);
    return { profiles: list, total: list.length };
  });

  app.get("/api/icp/active", async () => {
    const active = await icpStore.getActiveProfile(store.workspace.id);
    return active ?? DEFAULT_COMMERCIAL_ICP_PROFILE;
  });

  app.get("/api/icp/profiles/:id", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const profile = await icpStore.getProfile(id);
    if (!profile) return reply.code(404).send({ error: "perfil ICP não encontrado" });
    const history = await icpStore.listHistory(id);
    return { profile, history };
  });

  app.post("/api/icp/profiles", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "operator") {
      return reply.code(403).send({ error: "role insuficiente para criar perfil de ICP" });
    }
    const body = (req.body ?? {}) as Partial<CommercialIcpProfile>;
    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      return reply.code(400).send({ error: "nome do perfil ICP é obrigatório" });
    }
    const correlationId = randomUUID();
    const id = `icp_${randomUUID()}`;
    const profile: CommercialIcpProfile = {
      id,
      workspaceId: store.workspace.id,
      name: body.name.trim(),
      version: 1,
      status: "draft",
      ...(body.description ? { description: body.description } : {}),
      targetSegments: Array.isArray(body.targetSegments) ? body.targetSegments : [],
      targetCnaes: Array.isArray(body.targetCnaes) ? body.targetCnaes : [],
      targetSizes: Array.isArray(body.targetSizes) ? body.targetSizes : ["EPP", "MEDIO", "GRANDE"],
      targetUfs: Array.isArray(body.targetUfs) ? body.targetUfs : ["SP", "RJ", "MG", "PR", "SC", "RS"],
      inclusions: Array.isArray(body.inclusions) ? body.inclusions : DEFAULT_COMMERCIAL_ICP_PROFILE.inclusions,
      exclusions: Array.isArray(body.exclusions) ? body.exclusions : DEFAULT_COMMERCIAL_ICP_PROFILE.exclusions,
      weights: body.weights ?? DEFAULT_COMMERCIAL_ICP_PROFILE.weights,
      changeReason: body.changeReason ?? "Criação de novo perfil de ICP comercial",
      createdBy: act.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await icpStore.createProfile(profile);
    await audit(act.id, "icp.create", "CommercialIcpProfile", created.id, correlationId, "allowed", {
      name: created.name,
      version: created.version,
    });
    publish("icp.created.v1", correlationId, {
      profileId: created.id,
      name: created.name,
      version: created.version,
      createdBy: act.id,
    });
    return reply.code(201).send(created);
  });

  app.post("/api/icp/profiles/:id/version", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "operator") {
      return reply.code(403).send({ error: "role insuficiente para versionar perfil de ICP" });
    }
    const current = await icpStore.getProfile((req.params as { id: string }).id);
    if (!current) return reply.code(404).send({ error: "perfil ICP base não encontrado" });
    const body = (req.body ?? {}) as Partial<CommercialIcpProfile>;
    const changeReason = typeof body.changeReason === "string" && body.changeReason.trim()
      ? body.changeReason.trim()
      : "Atualização de critérios do Perfil de ICP";
    const correlationId = randomUUID();
    const newVersion = current.version + 1;
    const newProfile: CommercialIcpProfile = {
      ...current,
      id: `icp_${randomUUID()}`,
      version: newVersion,
      status: "draft",
      ...(body.description !== undefined ? { description: body.description } : {}),
      targetSegments: Array.isArray(body.targetSegments) ? body.targetSegments : current.targetSegments,
      targetCnaes: Array.isArray(body.targetCnaes) ? body.targetCnaes : current.targetCnaes,
      targetSizes: Array.isArray(body.targetSizes) ? body.targetSizes : current.targetSizes,
      targetUfs: Array.isArray(body.targetUfs) ? body.targetUfs : current.targetUfs,
      inclusions: Array.isArray(body.inclusions) ? body.inclusions : current.inclusions,
      exclusions: Array.isArray(body.exclusions) ? body.exclusions : current.exclusions,
      weights: body.weights ?? current.weights,
      changeReason,
      createdBy: act.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await icpStore.createProfile(newProfile);
    await audit(act.id, "icp.version", "CommercialIcpProfile", created.id, correlationId, "allowed", {
      previousProfileId: current.id,
      version: newVersion,
      reason: changeReason,
    });
    publish("icp.created.v1", correlationId, {
      profileId: created.id,
      name: created.name,
      version: created.version,
      createdBy: act.id,
    });
    return reply.code(201).send(created);
  });

  app.post("/api/icp/profiles/:id/submit-approval", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "operator") {
      return reply.code(403).send({ error: "role insuficiente para submeter perfil para aprovação" });
    }
    const profile = await icpStore.getProfile((req.params as { id: string }).id);
    if (!profile) return reply.code(404).send({ error: "perfil ICP não encontrado" });
    const correlationId = randomUUID();
    const approval = await store.createApproval({
      missionId: "mission_icp_approval",
      requestedBy: act.id,
      approverRole: "approver",
      action: "icp.activate",
      scope: `icp:${profile.id}:v${profile.version}`,
      reason: `Ativação do Perfil ICP '${profile.name}' (versão ${profile.version}): ${profile.changeReason ?? "Novas regras comerciais"}`,
      correlationId,
      preview: {
        profileId: profile.id,
        name: profile.name,
        version: profile.version,
        weights: profile.weights,
        targetCnaes: profile.targetCnaes,
      },
    });
    await audit(act.id, "icp.submit_approval", "CommercialIcpProfile", profile.id, correlationId, "allowed", {
      approvalId: approval.id,
    });
    publish("icp.approval_requested.v1", correlationId, {
      profileId: profile.id,
      version: profile.version,
      requestedBy: act.id,
    });
    return reply.code(201).send({ profile, approval });
  });

  app.post("/api/icp/compare", async (req, reply) => {
    const body = (req.body ?? {}) as {
      profileAId?: string;
      profileBId?: string;
      companyId?: string;
      companyData?: {
        cnpj: string;
        razaoSocial: string;
        nomeFantasia?: string;
        cnae?: string;
        porte?: string;
        situacao?: string;
        municipio?: string;
        uf?: string;
      };
    };
    if (!body.profileAId || !body.profileBId) {
      return reply.code(400).send({ error: "profileAId e profileBId são obrigatórios" });
    }
    const [pA, pB] = await Promise.all([
      icpStore.getProfile(body.profileAId),
      icpStore.getProfile(body.profileBId),
    ]);
    if (!pA) return reply.code(404).send({ error: `perfil A (${body.profileAId}) não encontrado` });
    if (!pB) return reply.code(404).send({ error: `perfil B (${body.profileBId}) não encontrado` });

    let comp = body.companyData;
    if (!comp && body.companyId) {
      const stored = await companies.getCompany(body.companyId);
      if (stored) {
        comp = {
          cnpj: stored.cnpj,
          razaoSocial: stored.razaoSocial,
          ...(stored.nomeFantasia ? { nomeFantasia: stored.nomeFantasia } : {}),
          ...(stored.cnae ? { cnae: stored.cnae } : {}),
          ...(stored.porte ? { porte: stored.porte } : {}),
          ...(stored.situacao ? { situacao: stored.situacao } : {}),
          ...(stored.municipio ? { municipio: stored.municipio } : {}),
          ...(stored.uf ? { uf: stored.uf } : {}),
        };
      }
    }
    if (!comp) {
      comp = {
        cnpj: "11222333000181",
        razaoSocial: "Empresa de Demonstração LTDA",
        cnae: "62.01-5-01",
        porte: "EPP",
        situacao: "MATRIZ ATIVA",
        municipio: "São Paulo",
        uf: "SP",
      };
    }
    const comparison = compareIcpEvaluation(comp, pA, pB);
    return comparison;
  });

  // =========================================================================
  // Onda 12 / Fase 05: Central de Comunicação Supervisionada e Sandbox
  // =========================================================================
  app.get("/api/communication/drafts", async (req) => {
    const q = req.query as { opportunityId?: string; status?: string };
    let drafts = await store.listDrafts();
    if (q.opportunityId) drafts = drafts.filter((d) => d.opportunityId === q.opportunityId);
    if (q.status) drafts = drafts.filter((d) => d.status === q.status);
    return { drafts, total: drafts.length };
  });

  app.get("/api/communication/drafts/:id", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const draft = await store.getDraft(id);
    if (!draft) return reply.code(404).send({ error: "rascunho de comunicação não encontrado" });
    return draft;
  });

  app.post("/api/communication/sandbox/dispatch", async (req, reply) => {
    const act = actor(req);
    const body = (req.body ?? {}) as {
      draftId?: string;
      opportunityId?: string;
      channel?: Channel;
      recipient?: string;
      subject?: string;
      content?: string;
      scenario?: "success" | "network_timeout" | "bounce" | "rate_limit" | "suppressed" | "unauthorized";
      correlationId?: string;
    };
    if (!body.recipient || !body.content) {
      return reply.code(400).send({ error: "recipient e content são obrigatórios para simulação" });
    }
    let isApproved = true;
    if (body.draftId) {
      const draft = await store.getDraft(body.draftId);
      if (draft && draft.status !== "approved") {
        isApproved = false;
      }
    }
    const correlationId = body.correlationId ?? randomUUID();
    const result = await dispatchSandboxMessage(sandboxStore, {
      workspaceId: store.workspace.id,
      draftId: body.draftId,
      opportunityId: body.opportunityId,
      channel: body.channel ?? "email",
      recipient: body.recipient,
      subject: body.subject,
      content: body.content,
      dispatchedBy: act.id,
      correlationId,
      scenario: body.scenario ?? "success",
      isDraftApproved: isApproved,
    });

    await audit(act.id, "communication.sandbox_dispatch", "CommunicationDispatch", result.dispatch.id, correlationId, "allowed", {
      status: result.dispatch.status,
      simulated: true,
      channel: result.dispatch.channel,
    });

    publish("communication.dispatched_simulated.v1", correlationId, {
      dispatchId: result.dispatch.id,
      channel: result.dispatch.channel,
      recipient: result.simulatedPayload.recipientMasked,
      status: result.dispatch.status,
      simulated: true,
      dispatchedBy: act.id,
    });

    return reply.code(result.duplicated ? 200 : 201).send(result);
  });

  app.get("/api/communication/dispatches", async (req) => {
    const q = req.query as { channel?: Channel; status?: string };
    const list = await sandboxStore.listDispatches(store.workspace.id, {
      ...(q.channel ? { channel: q.channel } : {}),
      ...(q.status ? { status: q.status as CommunicationDispatchStatus } : {}),
    });
    return { dispatches: list, total: list.length };
  });

  // =========================================================================
  // Onda 12 / Fase 06: Governança da Oferta Comercial
  // =========================================================================
  app.get("/api/offer-catalog", async (req) => {
    const q = req.query as { category?: OfferCategory; status?: OfferItemStatus };
    const items = await offerCatalog.listItems(store.workspace.id, {
      ...(q.category ? { category: q.category } : {}),
      ...(q.status ? { status: q.status } : {}),
    });
    return { items, total: items.length };
  });

  app.post("/api/offer-catalog", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "operator") {
      return reply.code(403).send({ error: "role insuficiente para registrar item no catálogo de oferta" });
    }
    const body = (req.body ?? {}) as Partial<CommercialOfferItem>;
    if (!body.title || !body.content || !body.category) {
      return reply.code(400).send({ error: "category, title e content são obrigatórios" });
    }
    const correlationId = randomUUID();
    const item: CommercialOfferItem = {
      id: `offer_${randomUUID()}`,
      workspaceId: store.workspace.id,
      category: body.category as OfferCategory,
      title: body.title.trim(),
      content: body.content.trim(),
      ...(body.evidenceUrl ? { evidenceUrl: body.evidenceUrl } : {}),
      status: "pending_validation", // Sempre pendente de validação inicial
      version: body.version ?? "offer-v1",
      createdBy: act.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await offerCatalog.saveItem(item);
    await audit(act.id, "offer.create", "CommercialOfferItem", item.id, correlationId, "allowed", {
      category: item.category,
      title: item.title,
    });
    publish("offer_catalog.item_added.v1", correlationId, {
      itemId: item.id,
      category: item.category,
      title: item.title,
      createdBy: act.id,
    });
    return reply.code(201).send(item);
  });

  app.post("/api/offer-catalog/:id/review", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "approver") {
      return reply.code(403).send({ error: "role insuficiente para aprovar alegação comercial" });
    }
    const id = (req.params as { id: string }).id;
    const body = (req.body ?? {}) as { decision?: "approved" | "rejected"; reason?: string };
    if (body.decision !== "approved" && body.decision !== "rejected") {
      return reply.code(400).send({ error: "decision deve ser 'approved' ou 'rejected'" });
    }
    const correlationId = randomUUID();
    let updated: CommercialOfferItem | null;
    if (body.decision === "approved") {
      updated = await offerCatalog.approveItem(id, act.id);
      if (!updated) return reply.code(404).send({ error: "item não encontrado" });
      publish("offer_catalog.item_approved.v1", correlationId, {
        itemId: updated.id,
        category: updated.category,
        approvedBy: act.id,
      });
    } else {
      updated = await offerCatalog.rejectItem(id, act.id, body.reason ?? "Rejeitado na revisão");
      if (!updated) return reply.code(404).send({ error: "item não encontrado" });
    }
    await audit(act.id, "offer.review", "CommercialOfferItem", updated.id, correlationId, "allowed", {
      decision: body.decision,
    });
    return updated;
  });

  app.post("/api/offer-catalog/:id/submit-approval", async (req, reply) => {
    const act = actor(req);
    const id = (req.params as { id: string }).id;
    const item = await offerCatalog.getItem(id);
    if (!item) return reply.code(404).send({ error: "item de oferta não encontrado" });
    const correlationId = randomUUID();
    const approval = await store.createApproval({
      missionId: "mission_offer_approval",
      requestedBy: act.id,
      approverRole: "approver",
      action: "offer.approve",
      scope: `offer:${item.id}`,
      reason: `Aprovação de alegação comercial '${item.title}' (${item.category})`,
      correlationId,
      preview: {
        itemId: item.id,
        title: item.title,
        category: item.category,
      },
    });
    return reply.code(201).send({ item, approval });
  });

  app.post("/api/offer-catalog/validate", async (req, reply) => {
    const body = (req.body ?? {}) as { claimRefs?: string[] };
    if (!Array.isArray(body.claimRefs)) {
      return reply.code(400).send({ error: "claimRefs deve ser um array de referências/IDs" });
    }
    const items = await offerCatalog.listItems(store.workspace.id);
    const result = validateDraftClaims(body.claimRefs, items);
    return result;
  });

  app.post("/api/offer-catalog/validate-claims", async (req, reply) => {
    const body = (req.body ?? {}) as { claimRefs?: string[] };
    if (!Array.isArray(body.claimRefs)) {
      return reply.code(400).send({ error: "claimRefs deve ser um array de referências/IDs" });
    }
    const items = await offerCatalog.listItems(store.workspace.id);
    const result = validateDraftClaims(body.claimRefs, items);
    return result;
  });

  // =========================================================================
  // Onda 13: Prontidão Comercial, Piloto Supervisionado e Ficha Consolidada
  // =========================================================================

  app.get("/api/commercial/readiness", async () => {
    const items = await offerCatalog.listItems(store.workspace.id);
    const report = evaluateCommercialReadiness(items, store.workspace.id);
    return report;
  });

  app.get("/api/commercial/dossier/:opportunityId", async (req, reply) => {
    const oppId = (req.params as { opportunityId: string }).opportunityId;
    try {
      const dossier = await buildConsolidatedDossier(store, oppId, {
        opportunities,
        companies,
        icpStore,
        offerCatalog,
      });
      // ABS05-T03: confiança por campo no dossiê (verified | inferred | missing).
      const fields = dossier as unknown as Record<string, unknown>;
      const present = Object.keys(fields).filter((k) => fields[k] !== undefined && fields[k] !== null && fields[k] !== "");
      const allFields = DOSSIER_COMPLETENESS_FIELDS.map((f) => f.field);
      const direct = ["cnpj", "razaoSocial", "cnae", "municipio", "uf", "situacao"];
      const confidence = buildConfidenceMap({
        verifiedFields: present.filter((f) => direct.includes(f)),
        inferredFields: present.filter((f) => !direct.includes(f)),
        allFields,
      });
      const completeness = dossierCompleteness(fields);
      return { ...exportDossierWithConfidence({ dossier: fields, confidence }), _completeness: completeness };
    } catch (e) {
      return reply.code(404).send({ error: (e as Error).message });
    }
  });

  app.post("/api/leads/:id/onboard-opportunity", async (req, reply) => {
    const act = actor(req);
    const id = (req.params as { id: string }).id;
    const body = (req.body ?? {}) as {
      runMissionNow?: boolean;
      icpProfileId?: string;
    };
    try {
      const result = await onboardVoluntaryLead(
        store,
        id,
        act.id,
        {
          opportunities,
          companies,
          icpStore,
          offerCatalog,
        },
        {
          ...(body.runMissionNow ? { runMissionNow: true } : {}),
          ...(typeof body.icpProfileId === "string" ? { icpProfileId: body.icpProfileId } : {}),
        },
      );
      return reply.code(201).send(result);
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.get("/api/metrics/pilot", async () => {
    const metrics = await getPilotMetrics(store, {
      opportunities,
      companies,
    });
    return metrics;
  });

  app.post("/api/opportunities/:id/dossier/review", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "approver") {
      return reply.code(403).send({ error: "role insuficiente para homologar preparação de dossiê" });
    }
    const id = (req.params as { id: string }).id;
    const body = (req.body ?? {}) as { decision?: "approved" | "rejected"; reason?: string };
    if (body.decision !== "approved" && body.decision !== "rejected") {
      return reply.code(400).send({ error: "decision deve ser 'approved' ou 'rejected'" });
    }
    const opp = await opportunities.getOpportunity(id);
    if (!opp) return reply.code(404).send({ error: "oportunidade não encontrada" });

    // Encontra a aprovação correspondente da oportunidade ou missão
    const pendingApprovals = await store.listApprovals("pending");
    let approval = pendingApprovals.find(
      (a) =>
        (a.preview as Record<string, unknown>)?.opportunityId === id ||
        (opp.missionId && a.missionId === opp.missionId),
    );

    const correlationId = randomUUID();
    if (!approval) {
      approval = await store.createApproval({
        missionId: opp.missionId ?? "mission_dossier_review",
        requestedBy: "agent:pledge",
        approverRole: "approver",
        action: "dossier.approve_preparation",
        scope: `opportunity:${opp.id}`,
        reason: `Homologação humana de preparação de dossiê da oportunidade ${opp.id}`,
        correlationId,
        preview: {
          opportunityId: opp.id,
          stage: opp.stage,
        },
      });
    }

    const decisionResult = await decideApproval(
      store,
      approval.id,
      body.decision,
      act.id,
      body.reason ?? (body.decision === "approved" ? "Preparação de dossiê comercial homologada" : "Preparação rejeitada"),
      { opportunities, companies, icpStore, offerCatalog },
    );

    return {
      success: true,
      decision: body.decision,
      approval: decisionResult.approval,
      opportunity: decisionResult.opportunity ?? opp,
      externalSendBlocked: true,
      note: "Material comercial homologado para preparação humana. Disparo externo permanece bloqueado pela política de governança.",
    };
  });

  // ---- Auditoria / Eventos / Métricas ----
  app.get("/api/audit", async (req) => {
    const q = req.query as { correlationId?: string; outcome?: "allowed" | "denied" | "info"; limit?: string };
    return store.listAudit({
      ...(q.correlationId !== undefined ? { correlationId: q.correlationId } : {}),
      ...(q.outcome !== undefined ? { outcome: q.outcome } : {}),
      limit: q.limit ? Number(q.limit) : 500,
    });
  });

  app.get("/api/events", async (req) => {
    const q = req.query as { correlationId?: string; eventType?: string; after?: string; limit?: string };
    const persisted = store as StorePort & { listPersistedEvents?: (f?: { correlationId?: string; limit?: number }) => Promise<unknown[]> };
    if (typeof persisted.listPersistedEvents === "function") {
      return persisted.listPersistedEvents({
        ...(q.correlationId !== undefined ? { correlationId: q.correlationId } : {}),
        limit: q.limit ? Number(q.limit) : 500,
      });
    }
    return eventBus.list({
      ...(q.correlationId !== undefined ? { correlationId: q.correlationId } : {}),
      ...(q.eventType !== undefined ? { eventType: q.eventType as never } : {}),
      ...(q.after !== undefined ? { after: q.after } : {}),
      limit: q.limit ? Number(q.limit) : 500,
    });
  });

  app.get("/api/events/stream", async (req, reply) => {
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    // GENESIS G02: hello honesto — antes mode:"mock"/simulated:true fixos.
    reply.raw.write(`event: hello\ndata: ${JSON.stringify({ mode: ctx.persistence === "postgres" ? "postgres" : "mock", aiMode: aiGateway.status().mode, simulated: aiGateway.status().mode !== "real", persistence: ctx.persistence ?? "memory" })}\n\n`);
    const unsub = eventBus.subscribe((event) => {
      reply.raw.write(`id: ${event.eventId}\nevent: ${event.eventType}\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const heartbeat = setInterval(() => {
      reply.raw.write(`: hb ${new Date().toISOString()}\n\n`);
    }, 15000);
    req.raw.on("close", () => {
      unsub();
      clearInterval(heartbeat);
    });
    return reply;
  });

  app.get("/api/metrics", async () => metricsSnapshot());

  // ================= Onda 21 — Analytics comercial (ABS04) =================
  // Todas as métricas são derivadas das fontes já escopadas por workspaceId
  // (empresas, oportunidades, timeline, ledger de custos). O funil devolve
  // também a reconciliação independente (reconcileFunnel) — se `ok` for
  // false, os números NÃO reconciliam e o cliente deve desconfiar.
  async function loadAnalyticsInputs() {
    const allCompanies: { id: string; fonte: string; reviewStatus: string }[] = [];
    let page = 1;
    for (;;) {
      const res = await companies.listCompanies({ page, pageSize: 200 });
      allCompanies.push(...res.items);
      if (res.items.length < 200 || allCompanies.length >= res.total) break;
      page += 1;
    }
    const allOpportunities: {
      id: string;
      companyId?: string | undefined;
      leadId?: string | undefined;
      source?: string | undefined;
      createdAt: string;
      approvedAt?: string | undefined;
      currentAgentId?: string | undefined;
    }[] = [];
    page = 1;
    for (;;) {
      const res = await opportunities.listOpportunities({ page, pageSize: 200 });
      allOpportunities.push(...res.items);
      if (res.items.length < 200 || allOpportunities.length >= res.total) break;
      page += 1;
    }
    const events = await timelineStore.listAll(wsId);
    const usagePage = await costs.usage({ limit: 500 });
    return { allCompanies, allOpportunities, events, usage: usagePage.items };
  }

  app.get("/api/analytics/funnel", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const { allCompanies, allOpportunities, events, usage } = await loadAnalyticsInputs();
    const funnel = buildFunnel(wsId, allCompanies, allOpportunities, events, usage);
    const reconciliation = reconcileFunnel(allCompanies, allOpportunities, events, funnel);
    return { funnel, reconciliation };
  });

  app.get("/api/analytics/cohort", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const { allOpportunities, events } = await loadAnalyticsInputs();
    return { workspaceId: wsId, cohorts: buildCohorts(allOpportunities, events) };
  });

  app.get("/api/analytics/stage-times", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const { allOpportunities } = await loadAnalyticsInputs();
    const histories = await Promise.all(
      allOpportunities.map((o) => opportunities.opportunityHistory(o.id)),
    );
    return {
      workspaceId: wsId,
      stageTimes: buildStageTimes(
        histories.map((h) =>
          h.map((e) => ({ opportunityId: e.opportunityId, toStage: e.toStage, occurredAt: e.occurredAt, action: e.action })),
        ),
      ),
    };
  });

  app.get("/api/analytics/export", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const format = ((req.query as { format?: string } | undefined)?.format ?? "csv").toLowerCase();
    if (format !== "csv") {
      return reply.code(400).send({ error: "format inválido — só csv nesta onda (PDF sem gerador local sem custo)" });
    }
    const { allCompanies, allOpportunities, events, usage } = await loadAnalyticsInputs();
    const funnel = buildFunnel(wsId, allCompanies, allOpportunities, events, usage);
    const cohorts = buildCohorts(allOpportunities, events);
    const histories = await Promise.all(allOpportunities.map((o) => opportunities.opportunityHistory(o.id)));
    const stageTimes = buildStageTimes(
      histories.map((h) =>
        h.map((e) => ({ opportunityId: e.opportunityId, toStage: e.toStage, occurredAt: e.occurredAt, action: e.action })),
      ),
    );
    const reconciliation = reconcileFunnel(allCompanies, allOpportunities, events, funnel);
    if (!reconciliation.ok) {
      return reply
        .code(500)
        .send({ error: "números não reconciliam com as fontes", mismatches: reconciliation.mismatches });
    }
    const csv = buildExecutiveCsv({ funnel, cohorts, stageTimes });
    return reply
      .type("text/csv; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="bgo-relatorio-executivo-${wsId}.csv"`)
      .send(csv);
  });

  // ================= Onda 22 — Config por workspace (ABS04) =================
  app.get("/api/workspace/config", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const config = await workspaceConfigStore.get(wsId);
    return { config: config ?? defaultWorkspaceConfig(wsId, actor.id) };
  });

  app.put("/api/workspace/config", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    if (!canManageWorkspace(actor.role)) {
      await audit(actor.id, "workspace.config.update", "WorkspaceConfig", wsId, randomUUID(), "denied", { role: actor.role });
      return reply.code(403).send({ error: "só owner/admin pode alterar a config do workspace" });
    }
    const body = (req.body ?? {}) as {
      icpProfileId?: string;
      tariffsVersion?: string;
      allowedProviders?: string[];
      budgets?: { dailyUnits?: number; monthlyUnits?: number };
    };
    const errors = validateWorkspaceConfig(body);
    if (errors.length > 0) return reply.code(400).send({ error: "config inválida", errors });
    const current = (await workspaceConfigStore.get(wsId)) ?? defaultWorkspaceConfig(wsId, actor.id);
    const updated = await workspaceConfigStore.upsert(applyWorkspaceConfigUpdate(current, body, actor.id));
    await audit(actor.id, "workspace.config.update", "WorkspaceConfig", wsId, randomUUID(), "allowed", {
      allowedProviders: updated.allowedProviders,
      budgets: updated.budgets,
    });
    return { config: updated };
  });

  // ---- NEXUS N11 — hardening onda 18 (sem credencial externa autorizada) ----
  // G172 segue BLOQUEADO (sem credencial: nenhuma chamada real é feita). No
  // lugar do piloto com inferência real, a onda 18 prevê hardening: métricas
  // de host, rate-limit por agente (no gateway), alertas de orçamento
  // proativos e monitoramento de saúde API/worker. Tudo abaixo é disso.
  const startedAt = ctx.startedAt ?? Date.now();

  /** Probe do Ollama local (127.0.0.1:11434) com timeout curto — nunca trava a rota. */
  async function probeOllama(): Promise<{ reachable: boolean; latencyMs: number; models?: number; error?: string }> {
    const t0 = Date.now();
    try {
      const res = await fetch("http://127.0.0.1:11434/api/tags", { signal: AbortSignal.timeout(2000) });
      const latencyMs = Date.now() - t0;
      if (!res.ok) return { reachable: false, latencyMs, error: `HTTP ${res.status}` };
      const body = (await res.json().catch(() => ({}))) as { models?: unknown[] };
      return { reachable: true, latencyMs, models: Array.isArray(body.models) ? body.models.length : 0 };
    } catch (e) {
      return { reachable: false, latencyMs: Date.now() - t0, error: (e as Error).message };
    }
  }

  app.get("/api/ops/host", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const mem = process.memoryUsage();
    const ollama = await probeOllama();
    return {
      cpu: { cores: os.cpus().length, model: os.cpus()[0]?.model ?? "desconhecido", loadavg: os.loadavg() },
      memory: {
        totalMb: Math.round(os.totalmem() / 1024 / 1024),
        freeMb: Math.round(os.freemem() / 1024 / 1024),
        usedMb: Math.round((os.totalmem() - os.freemem()) / 1024 / 1024),
      },
      process: { rssMb: Math.round(mem.rss / 1024 / 1024), heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024) },
      uptimeSec: Math.floor(process.uptime()),
      node: process.version,
      platform: os.platform(),
      ollama,
      note: "Ollama indisponível = inferência local fora do ar; o gateway segue no mock SIMULADO (sem custo, sem PII externa).",
    };
  });

  app.get("/api/ops/health", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const queue = ctx.queue;
    const [counts, heartbeat, registry, budget] = await Promise.all([
      queue ? queue.counts().catch(() => null) : Promise.resolve(null),
      queue ? queue.readHeartbeat().catch(() => null) : Promise.resolve(null),
      aiGateway.router.getRegistry(),
      costs.budgetStatus(),
    ]);
    const heartbeatAgeSec = heartbeat ? Math.max(0, Math.floor((Date.now() - new Date(heartbeat.at).getTime()) / 1000)) : null;
    const dlqDepth =
      counts !== null ? Object.values(counts.dlq).reduce<number>((a, v) => a + (v ?? 0), 0) : null;
    return {
      api: {
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
        persistence: ctx.persistence ?? "memory",
        mode: aiGateway.status().mode,
        simulated: aiGateway.status().mode !== "real",
      },
      queue: {
        configured: queue !== undefined,
        backend: queue?.backend ?? null,
        counts,
        dlqDepth,
      },
      worker: {
        heartbeat,
        heartbeatAgeSec,
        // null = sem observabilidade (fila não configurada); false = heartbeat velho/ausente.
        alive: queue === undefined ? null : heartbeat !== null && heartbeatAgeSec !== null && heartbeatAgeSec <= 30,
      },
      ai: {
        mode: aiGateway.status().mode,
        activeProviderId: registry.activeProviderId,
        agentRateLimits: aiGateway.router.agentRateLimitStatus(),
      },
      budget: {
        blocked: budget.blocked,
        daily: budget.daily,
        monthly: budget.monthly,
        ...(budget.reason !== undefined ? { reason: budget.reason } : {}),
      },
      // G172: sem credencial externa autorizada, inferência real é BLOQUEADA (não "pendente").
      g172: {
        status: "BLOQUEADO",
        reason: "sem credencial externa autorizada (Groq/Gemini/OpenRouter/Cloudflare) — nenhuma chamada real é feita; modo SIMULADO",
      },
    };
  });

  // ---- Status dos provedores de IA (transparência: sempre declara modo) ----
  app.get("/api/ai/status", async () => ({
    ...aiGateway.status(),
    note: "BGO Multi-Provider AI Gateway (Onda 14) — Prioridade local gratuita",
  }));

  // Onda 14: Registro central e hardware dos provedores
  app.get("/api/ai/providers", async () => {
    return aiGateway.router.getRegistry();
  });

  // Onda 14: Teste controlado de provedor com payload sintético
  app.post("/api/ai/providers/:id/test", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const { id } = req.params as { id: string };
    const res = await aiGateway.router.testProvider(id);
    await audit(actor.id, "ai.provider_test", "AiProvider", id, randomUUID(), res.ok ? "allowed" : "denied", {
      provider: res.provider,
      model: res.model,
      status: res.status,
      latencyMs: res.latencyMs,
      error: res.error ?? null,
    });
    return res;
  });

  // Onda 14: Reordenação da prioridade de provedores
  app.post("/api/ai/providers/priority", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    if (actor.role === "auditor") {
      return reply.code(403).send({ error: "role auditor não pode alterar prioridade de IA" });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const priority = Array.isArray(body.priority)
      ? body.priority.filter((p): p is string => typeof p === "string")
      : [];
    if (priority.length === 0) {
      return reply.code(400).send({ error: "lista de prioridade inválida" });
    }
    aiGateway.router.setPriority(priority);
    const registry = await aiGateway.router.getRegistry();
    await audit(actor.id, "ai.priority_update", "AiRouter", "priority", randomUUID(), "allowed", {
      priority,
    });
    return registry;
  });

  // Onda 14: Histórico de inferências e auditoria
  app.get("/api/ai/history", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    return {
      history: aiGateway.router.getHistory(),
      total: aiGateway.router.getHistory().length,
    };
  });

  // Diagnóstico comercial do Meridian (Onda 03 + Onda 14 Multiprovedor) — autenticado, auditado,
  // nunca dispara ação externa; saída passa pela guarda anti-promoções.
  app.post("/api/ai/meridian-diagnose", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    if (!(await centralLimiter.check("ai-diagnose", actor.id)).allowed) {
      return reply.code(429).send({ error: "limite de diagnósticos por hora atingido" });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const correlationId = randomUUID();
    const leadId = typeof body.leadId === "string" ? body.leadId : undefined;
    let leadData: Record<string, unknown> = { ...((body.lead as Record<string, unknown> | undefined) ?? {}) };
    if (leadId) {
      const lead = await store.getLead(leadId);
      if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
      leadData = { id: lead.id, name: lead.name, company: lead.company, interest: lead.interest, source: lead.source, status: lead.status };
    }
    // Onda 10/G96 — orçamento diário/mensal bloqueia antes da inferência
    const budget = await costs.assertBudget();
    if (!budget.allowed) {
      await audit(actor.id, "ai.budget_blocked", "AiUsage", "budget", correlationId, "denied", { reason: budget.reason });
      return reply.code(429).send({ error: `orçamento de IA excedido: ${budget.reason}` });
    }
    const result = await meridianDiagnose(aiGateway, {
      ...leadData,
      ...(typeof body.missionId === "string" ? { missionId: body.missionId } : {}),
      correlationId,
      ...(typeof body.icp === "object" && body.icp !== null ? { icp: body.icp } : { icp: ICP_HYPOTHESIS }),
      approvedClaims: approvedClaimIds(),
      ...(typeof body.preferredProvider === "string" ? { preferredProvider: body.preferredProvider } : {}),
      ...(typeof body.preferredModel === "string" ? { preferredModel: body.preferredModel } : {}),
      ...(typeof body.forceReal === "boolean" ? { forceReal: body.forceReal } : {}),
    });
    await audit(actor.id, "ai.meridian_diagnose", "Lead", leadId ?? "adhoc", correlationId, result.ok ? "allowed" : "denied", {
      simulated: result.simulated,
      provider: result.provider,
      model: result.model,
      promptVersion: result.promptVersion,
      rejectedReason: result.rejectedReason ?? null,
      isLocal: Boolean(result.isLocal),
    });
    return { ...result, correlationId, simulated: result.simulated };
  });

  // ---- Onda 15: tarefas supervisionadas dos 5 agentes restantes ----
  // Mesma disciplina do Meridian: auth, rate limit, orçamento, auditoria,
  // sanitize de PII, validação de schema e guarda anti-promoções.
  app.post("/api/ai/agent-task", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    if (!(await centralLimiter.check("ai-task", actor.id)).allowed) {
      return reply.code(429).send({ error: "limite de tarefas de IA por hora atingido" });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const agentId = body.agentId;
    const valid: AgentTaskId[] = ["scout", "beacon", "relay", "pledge", "aegis"];
    if (typeof agentId !== "string" || !valid.includes(agentId as AgentTaskId)) {
      return reply.code(400).send({ error: `agentId deve ser um de: ${valid.join(", ")}` });
    }
    const input = (body.input ?? {}) as Record<string, unknown>;
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return reply.code(400).send({ error: "input deve ser um objeto" });
    }
    const missionId = typeof body.missionId === "string" ? body.missionId : undefined;
    const correlationId = randomUUID();
    const missionType =
      typeof body.missionType === "string" &&
      ["opportunity-prospecting", "lead-qualification", "demo-flow", "cadence-followup"].includes(body.missionType)
        ? (body.missionType as "opportunity-prospecting" | "lead-qualification" | "demo-flow" | "cadence-followup")
        : undefined;
    const preferredProvider = typeof body.preferredProvider === "string" ? body.preferredProvider : undefined;
    const budget = await costs.assertBudget();
    if (!budget.allowed) {
      await audit(actor.id, "ai.budget_blocked", "AiUsage", "budget", correlationId, "denied", { reason: budget.reason });
      return reply.code(429).send({ error: `orçamento de IA excedido: ${budget.reason}` });
    }
    const result = await agentTask(aiGateway, {
      agentId: agentId as AgentTaskId,
      input,
      ...(missionId !== undefined ? { missionId } : {}),
      correlationId,
      ...(missionType !== undefined ? { missionType } : {}),
      ...(preferredProvider !== undefined ? { preferredProvider } : {}),
      ...(Array.isArray(body.approvedClaims) ? { approvedClaims: body.approvedClaims.filter((c): c is string => typeof c === "string") } : {}),
    });
    await audit(actor.id, "ai.agent_task", agentId, agentId, correlationId, result.ok ? "allowed" : "denied", {
      simulated: result.simulated, provider: result.provider, model: result.model,
      promptVersion: result.promptVersion, missionType: result.missionType, fallbackUsed: result.fallbackUsed,
      rejectedReason: result.rejectedReason ?? null,
    });
    return { ...result, correlationId };
  });

  // ---- Scout: central de prospecção (Onda 10 + Onda 11) ----
  app.post("/api/scout/import", async (req, reply) => {
    const act = await requireAuth(req, reply);
    if (!act) return;
    if (act.role === "auditor") {
      return reply.code(403).send({ error: "role auditor não pode importar empresas" });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const csv = typeof body.csv === "string" ? body.csv : "";
    if (csv.length > 2_000_000) return reply.code(413).send({ error: "CSV excede 2MB" });
    const fonte = typeof body.fonte === "string" && body.fonte.trim() ? body.fonte.trim().slice(0, 120) : "csv-upload";
    const filename = typeof body.filename === "string" ? body.filename.slice(0, 200) : undefined;
    const missionId = typeof body.missionId === "string" ? body.missionId : undefined;
    const correlationId = randomUUID();
    const result = importCompaniesCsv(csv, { fonte });
    // Persistência: lote + empresas deduplicadas por CNPJ (transação por empresa).
    let batchId: string | undefined;
    let persisted = { inserted: 0, duplicates: 0 };
    try {
      const batch = await companies.createImportBatch({
        fonte,
        ...(filename !== undefined ? { filename } : {}),
        ...(missionId !== undefined ? { missionId } : {}),
        correlationId,
        totalRows: result.imported + result.duplicates + result.rejected.length,
        imported: result.imported,
        duplicates: result.duplicates,
        rejected: result.rejected.length,
        rejectedDetail: result.rejected.slice(0, 200),
        importedBy: act.id,
      });
      batchId = batch.id;
      persisted = await companies.upsertCompanies(batch.id, result.dossiers, missionId);
    } catch (e) {
      await audit(act.id, "scout.import.persist_failed", "CompanyImport", fonte, correlationId, "denied", {
        error: (e as Error).message,
      });
      return reply.code(500).send({ error: "falha ao persistir importação — nenhuma empresa gravada parcialmente" });
    }
    await audit(act.id, "scout.import", "CompanyImport", batchId ?? fonte, correlationId,
      result.imported > 0 || result.rejected.length === 0 ? "allowed" : "denied",
      { imported: result.imported, duplicates: result.duplicates, rejected: result.rejected.length, persistedInserted: persisted.inserted });
    publish("scout.import.completed.v1", correlationId, {
      batchId, imported: result.imported, duplicates: result.duplicates, rejected: result.rejected.length,
    }, { agentId: "scout" });
    return {
      ...result,
      batchId,
      persisted,
      correlationId,
      simulated: false,
      note: "dossiês = aderência heurística à ICP, não evidência de intenção de compra; empresa importada não é lead até revisão humana",
    };
  });

  app.get("/api/scout/imports", async () => companies.listImportBatches());

  app.get("/api/scout/companies", async (req) => {
    const q = req.query as Record<string, string>;
    const num = (v?: string) => (v !== undefined && v !== "" ? Number(v) : undefined);
    const page = await companies.listCompanies({
      ...(num(q.minScore) !== undefined ? { minScore: num(q.minScore)! } : {}),
      ...(num(q.maxScore) !== undefined ? { maxScore: num(q.maxScore)! } : {}),
      ...(q.uf ? { uf: q.uf } : {}),
      ...(q.municipio ? { municipio: q.municipio } : {}),
      ...(q.cnae ? { cnae: q.cnae } : {}),
      ...(q.porte ? { porte: q.porte } : {}),
      ...(q.situacao ? { situacao: q.situacao } : {}),
      ...(q.reviewStatus ? { reviewStatus: q.reviewStatus as CompanyReviewStatus } : {}),
      ...(q.q ? { q: q.q } : {}),
      ...(num(q.page) !== undefined ? { page: num(q.page)! } : {}),
      ...(num(q.pageSize) !== undefined ? { pageSize: num(q.pageSize)! } : {}),
    });
    const items = await Promise.all(
      page.items.map(async (c) => {
        const opp = await opportunities.getOpportunityByCompany(c.id);
        return {
          ...c,
          ...(opp ? { opportunityId: opp.id, opportunityStage: opp.stage } : {}),
        };
      }),
    );
    return { ...page, items };
  });

  app.get("/api/scout/companies/:id", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const company = await companies.getCompany(id);
    if (!company) return reply.code(404).send({ error: "empresa não encontrada" });
    const [history, opportunity] = await Promise.all([
      companies.companyHistory(id),
      opportunities.getOpportunityByCompany(id),
    ]);
    return { company, history, opportunity: opportunity ?? null };
  });

  app.post("/api/scout/companies/:id/review", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "operator" && act.role !== "approver") {
      return reply.code(403).send({ error: "role insuficiente para revisar empresa" });
    }
    const id = (req.params as { id: string }).id;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const decision = body.decision;
    if (decision !== "approved" && decision !== "rejected" && decision !== "archived") {
      return reply.code(400).send({ error: "decision deve ser approved|rejected|archived" });
    }
    const reason = typeof body.reason === "string" ? body.reason.slice(0, 500) : undefined;
    const correlationId = randomUUID();
    try {
      const company = await companies.reviewCompany(id, decision as CompanyReviewDecision, act.id, reason);
      await audit(act.id, `scout.company.${decision}`, "Company", id, correlationId, "allowed", {
        cnpj: company.cnpj, score: company.score, ...(reason !== undefined ? { reason } : {}),
      });
      publish("scout.company.reviewed.v1", correlationId, {
        companyId: id, cnpj: company.cnpj, decision, score: company.score,
      }, { agentId: "scout" });
      return company;
    } catch (e) {
      return reply.code(404).send({ error: (e as Error).message });
    }
  });

  // ---- Onda 11 / Fase 02: Criar oportunidade comercial a partir da Central Scout ----
  async function handlePromoteCompanyToOpportunity(
    companyId: string,
    body: Record<string, unknown>,
    act: Actor,
    reply: FastifyReply,
  ) {
    const correlationId = randomUUID();
    if (act.role !== "owner" && act.role !== "operator" && act.role !== "approver") {
      await audit(act.id, "opportunity.create.denied", "Company", companyId, correlationId, "denied", {
        reason: "role insuficiente",
        role: act.role,
      });
      return reply.code(403).send({ error: "role insuficiente para criar oportunidade comercial" });
    }

    const justification =
      typeof body.justification === "string" && body.justification.trim()
        ? body.justification.trim().slice(0, 500)
        : "Promoção autorizada da Central Scout para o Pipeline Comercial";
    const requireApproval = body.requireApproval === true;

    if (requireApproval) {
      const company = await companies.getCompany(companyId);
      if (!company) return reply.code(404).send({ error: "empresa não encontrada" });
      if (company.reviewStatus !== "approved") {
        return reply.code(409).send({
          error: `empresa precisa estar aprovada na Central Scout antes de criar oportunidade comercial (status atual: ${company.reviewStatus})`,
        });
      }
      const existing = await opportunities.getOpportunityByCompany(companyId);
      if (existing) {
        return reply.code(200).send({ opportunity: existing, created: false, duplicate: true, correlationId });
      }
      const approval = await store.createApproval({
        missionId: company.missionId ?? "mission_scout_promote",
        requestedBy: act.id,
        approverRole: "approver",
        action: "company.promote_opportunity",
        scope: `company:${company.id}`,
        reason: justification,
        correlationId,
        preview: {
          companyId: company.id,
          cnpj: company.cnpj,
          razaoSocial: company.razaoSocial,
          score: company.score,
          justification,
          correlationId,
        },
      });
      await audit(act.id, "approval.requested", "ApprovalRequest", approval.id, correlationId, "allowed", {
        action: "company.promote_opportunity",
        companyId: company.id,
      });
      publish(
        "approval.requested.v1",
        correlationId,
        {
          approvalId: approval.id,
          action: "company.promote_opportunity",
          requestedBy: act.id,
          scope: approval.scope,
          companyId: company.id,
        },
        { agentId: "pledge" },
      );
      return reply.code(202).send({ queuedForApproval: true, approval, correlationId });
    }

    try {
      const result = await opportunities.promoteCompany({
        companyId,
        approvedBy: act.id,
        justification,
        correlationId,
        ownerId: act.id,
        ...(typeof body.leadId === "string" && body.leadId ? { leadId: body.leadId } : {}),
      });
      if (result.created) {
        await audit(act.id, "opportunity.create", "Opportunity", result.opportunity.id, correlationId, "allowed", {
          companyId,
          stage: result.opportunity.stage,
          icpScore: result.opportunity.icpScore,
          priority: result.opportunity.priority,
          source: result.opportunity.source,
          justification,
        });
        publish(
          "opportunity.created.v1",
          correlationId,
          {
            opportunityId: result.opportunity.id,
            companyId,
            stage: result.opportunity.stage,
            icpScore: result.opportunity.icpScore,
            priority: result.opportunity.priority,
            approvedBy: act.id,
          },
          { agentId: "scout" },
        );
        return reply.code(201).send({ ...result, correlationId });
      }
      await audit(act.id, "opportunity.create.duplicate", "Opportunity", result.opportunity.id, correlationId, "info", {
        companyId,
        opportunityId: result.opportunity.id,
      });
      return reply.code(200).send({ ...result, correlationId });
    } catch (e) {
      const msg = (e as Error).message;
      await audit(act.id, "opportunity.create.denied", "Company", companyId, correlationId, "denied", {
        error: msg,
      });
      if (msg.includes("não encontrada")) {
        return reply.code(404).send({ error: msg });
      }
      return reply.code(409).send({ error: msg });
    }
  }

  app.post("/api/scout/companies/:id/opportunity", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const body = (req.body ?? {}) as Record<string, unknown>;
    return handlePromoteCompanyToOpportunity(id, body, actor(req), reply);
  });

  app.post("/api/opportunities", async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const companyId = typeof body.companyId === "string" ? body.companyId : "";
    if (!companyId) return reply.code(400).send({ error: "companyId obrigatório" });
    return handlePromoteCompanyToOpportunity(companyId, body, actor(req), reply);
  });

  // ---- Onda 11 / Fase 04: Pipeline Comercial Visual ----
  app.get("/api/opportunities", async (req) => {
    const q = req.query as Record<string, string>;
    const num = (v?: string) => (v !== undefined && v !== "" ? Number(v) : undefined);
    const [page, pendingApprovals, approvedCompaniesPage] = await Promise.all([
      opportunities.listOpportunities({
        ...(q.stage ? { stage: q.stage as OpportunityStage } : {}),
        ...(q.currentAgentId ? { currentAgentId: q.currentAgentId } : {}),
        ...(q.priority ? { priority: q.priority as OpportunityPriority } : {}),
        ...(q.companyId ? { companyId: q.companyId } : {}),
        ...(num(q.minScore) !== undefined ? { minScore: num(q.minScore)! } : {}),
        ...(num(q.maxScore) !== undefined ? { maxScore: num(q.maxScore)! } : {}),
        ...(q.q ? { q: q.q } : {}),
        ...(num(q.page) !== undefined ? { page: num(q.page)! } : {}),
        ...(num(q.pageSize) !== undefined ? { pageSize: num(q.pageSize)! } : {}),
      }),
      store.listApprovals("pending"),
      companies.listCompanies({ reviewStatus: "approved", pageSize: 200 }),
    ]);

    const items = page.items.map((o) => {
      const pendingApprovalsCount = pendingApprovals.filter(
        (a) =>
          (o.missionId && a.missionId === o.missionId) ||
          a.scope.includes(o.id) ||
          (a.preview && (a.preview as Record<string, unknown>).opportunityId === o.id),
      ).length;
      return { ...o, pendingApprovalsCount };
    });

    const approvedWithOpp = await Promise.all(
      approvedCompaniesPage.items.map(async (c) => ({
        company: c,
        opp: await opportunities.getOpportunityByCompany(c.id),
      })),
    );
    const approvedCompaniesReady = approvedWithOpp.filter((x) => !x.opp).map((x) => x.company);

    return {
      ...page,
      items,
      approvedCompaniesReady,
      stageLabels: OPPORTUNITY_STAGE_LABELS,
      validTransitions: OPPORTUNITY_TRANSITIONS,
    };
  });

  app.get("/api/opportunities/:id", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const opp = await opportunities.getOpportunity(id);
    if (!opp) return reply.code(404).send({ error: "oportunidade não encontrada" });
    const [company, history, companyHistory, mission, allDrafts, allApprovals] = await Promise.all([
      opp.companyId ? companies.getCompany(opp.companyId) : Promise.resolve(undefined),
      opportunities.opportunityHistory(opp.id),
      opp.companyId ? companies.companyHistory(opp.companyId) : Promise.resolve([]),
      opp.missionId ? store.getMission(opp.missionId) : Promise.resolve(undefined),
      store.listDrafts(),
      store.listApprovals(),
    ]);
    const tasks = opp.missionId ? await store.listTasks(opp.missionId) : [];
    const rawRuns = opp.missionId ? await store.listRuns(opp.missionId) : [];
    const runs = await Promise.all(rawRuns.map(async (r) => ({ ...r, steps: await store.listSteps(r.id) })));
    const drafts = allDrafts.filter(
      (d) => d.opportunityId === opp.id || (opp.missionId !== undefined && d.missionId === opp.missionId),
    );
    const approvals = allApprovals.filter(
      (a) =>
        (opp.missionId !== undefined && a.missionId === opp.missionId) ||
        a.scope.includes(opp.id) ||
        (opp.companyId ? a.scope.includes(opp.companyId) : false) ||
        (a.preview && (a.preview as Record<string, unknown>).opportunityId === opp.id),
    );
    return {
      opportunity: opp,
      company: company ?? null,
      history,
      companyHistory,
      mission: mission ?? null,
      tasks,
      runs,
      drafts,
      approvals,
      validTransitions: OPPORTUNITY_TRANSITIONS[opp.stage] ?? [],
      maxDirectPriority: maxPriorityForScore(opp.icpScore),
      stageLabels: OPPORTUNITY_STAGE_LABELS,
    };
  });

  app.post("/api/opportunities/:id/transition", async (req, reply) => {
    const act = actor(req);
    const id = (req.params as { id: string }).id;
    const correlationId = randomUUID();
    if (act.role !== "owner" && act.role !== "operator" && act.role !== "approver") {
      await audit(act.id, "opportunity.transition.denied", "Opportunity", id, correlationId, "denied", {
        reason: "role insuficiente",
        role: act.role,
      });
      return reply.code(403).send({ error: "role insuficiente para movimentar oportunidade no pipeline" });
    }
    const opp = await opportunities.getOpportunity(id);
    if (!opp) return reply.code(404).send({ error: "oportunidade não encontrada" });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const to = body.to as OpportunityStage | undefined;
    if (!to || !(to in OPPORTUNITY_TRANSITIONS)) {
      return reply.code(400).send({ error: "estágio de destino inválido" });
    }
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : undefined;
    const currentAgentId =
      body.currentAgentId === null
        ? null
        : typeof body.currentAgentId === "string"
          ? body.currentAgentId
          : undefined;
    const nextAction =
      body.nextAction === null
        ? null
        : typeof body.nextAction === "string"
          ? body.nextAction.slice(0, 500)
          : undefined;

    try {
      assertOpportunityTransition(opp.stage, to, reason);
    } catch (e) {
      await audit(act.id, "opportunity.transition.denied", "Opportunity", id, correlationId, "denied", {
        fromStage: opp.stage,
        toStage: to,
        error: (e as Error).message,
      });
      return reply.code(409).send({ error: (e as Error).message });
    }

    if (body.requireApproval === true) {
      const approval = await store.createApproval({
        missionId: opp.missionId ?? "mission_pipeline",
        requestedBy: act.id,
        approverRole: "approver",
        action: "opportunity.sensitive_change",
        scope: `opportunity:${opp.id}:stage:${to}`,
        reason: reason ?? `Alteração comercial sensível de estágio: ${opp.stage} → ${to}`,
        correlationId,
        preview: {
          opportunityId: opp.id,
          companyId: opp.companyId,
          fromStage: opp.stage,
          toStage: to,
          ...(reason !== undefined ? { reason } : {}),
          ...(currentAgentId !== undefined ? { currentAgentId } : {}),
          ...(nextAction !== undefined ? { nextAction } : {}),
          correlationId,
        },
      });
      await audit(act.id, "approval.requested", "ApprovalRequest", approval.id, correlationId, "allowed", {
        action: "opportunity.sensitive_change",
        opportunityId: opp.id,
        toStage: to,
      });
      publish(
        "approval.requested.v1",
        correlationId,
        {
          approvalId: approval.id,
          action: "opportunity.sensitive_change",
          requestedBy: act.id,
          scope: approval.scope,
          opportunityId: opp.id,
          toStage: to,
        },
        { ...(opp.missionId ? { missionId: opp.missionId } : {}), agentId: "pledge" },
      );
      return reply.code(202).send({ queuedForApproval: true, approval, correlationId });
    }

    const fromStage = opp.stage;
    const updated = await opportunities.transitionOpportunity(id, to, act.id, {
      ...(reason !== undefined ? { reason } : {}),
      ...(currentAgentId !== undefined ? { currentAgentId } : {}),
      ...(nextAction !== undefined ? { nextAction } : {}),
      correlationId,
    });
    await audit(act.id, "opportunity.transition", "Opportunity", id, correlationId, "allowed", {
      fromStage,
      toStage: to,
      ...(reason !== undefined ? { reason } : {}),
    });
    publish(
      "opportunity.stage_changed.v1",
      correlationId,
      {
        opportunityId: id,
        companyId: opp.companyId,
        fromStage,
        toStage: to,
        actor: act.id,
        ...(reason !== undefined ? { reason } : {}),
      },
      { ...(opp.missionId ? { missionId: opp.missionId } : {}), ...(updated.currentAgentId ? { agentId: updated.currentAgentId } : {}) },
    );
    return updated;
  });

  app.post("/api/opportunities/:id/priority", async (req, reply) => {
    const act = actor(req);
    const id = (req.params as { id: string }).id;
    const correlationId = randomUUID();
    if (act.role !== "owner" && act.role !== "operator" && act.role !== "approver") {
      await audit(act.id, "opportunity.priority.denied", "Opportunity", id, correlationId, "denied", {
        reason: "role insuficiente",
      });
      return reply.code(403).send({ error: "role insuficiente para alterar prioridade comercial" });
    }
    const opp = await opportunities.getOpportunity(id);
    if (!opp) return reply.code(404).send({ error: "oportunidade não encontrada" });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const priority = body.priority as OpportunityPriority | undefined;
    if (priority !== "low" && priority !== "normal" && priority !== "high" && priority !== "critical") {
      return reply.code(400).send({ error: "priority deve ser low|normal|high|critical" });
    }
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : undefined;
    const rule = checkPriorityRule(opp.icpScore, priority);

    if (!rule.allowedDirect) {
      const approval = await store.createApproval({
        missionId: opp.missionId ?? "mission_pipeline_priority",
        requestedBy: act.id,
        approverRole: "approver",
        action: "opportunity.priority_override",
        scope: `opportunity:${opp.id}:priority:${priority}`,
        reason: reason ?? rule.reason ?? `Exceção de prioridade comercial: ${opp.priority} → ${priority}`,
        correlationId,
        preview: {
          opportunityId: opp.id,
          companyId: opp.companyId,
          fromPriority: opp.priority,
          priority,
          icpScore: opp.icpScore,
          maxAllowed: rule.maxAllowed,
          reason: reason ?? rule.reason,
          correlationId,
        },
      });
      await audit(act.id, "approval.requested", "ApprovalRequest", approval.id, correlationId, "allowed", {
        action: "opportunity.priority_override",
        opportunityId: opp.id,
        fromPriority: opp.priority,
        requestedPriority: priority,
        maxAllowed: rule.maxAllowed,
      });
      publish(
        "approval.requested.v1",
        correlationId,
        {
          approvalId: approval.id,
          action: "opportunity.priority_override",
          requestedBy: act.id,
          scope: approval.scope,
          opportunityId: opp.id,
          requestedPriority: priority,
        },
        { ...(opp.missionId ? { missionId: opp.missionId } : {}), agentId: "pledge" },
      );
      return reply.code(202).send({ queuedForApproval: true, approval, rule, correlationId });
    }

    const fromPriority = opp.priority;
    const updated = await opportunities.updateOpportunity(
      id,
      { priority },
      act.id,
      {
        action: "priority_changed",
        reason: reason ?? `Prioridade ajustada dentro do teto determinístico (${rule.maxAllowed})`,
        details: { fromPriority, toPriority: priority, icpScore: opp.icpScore },
        correlationId,
      },
    );
    await audit(act.id, "opportunity.priority_changed", "Opportunity", id, correlationId, "allowed", {
      fromPriority,
      toPriority: priority,
    });
    publish(
      "opportunity.priority_changed.v1",
      correlationId,
      { opportunityId: id, fromPriority, toPriority: priority, actor: act.id },
      { ...(opp.missionId ? { missionId: opp.missionId } : {}), agentId: "meridian" },
    );
    return { opportunity: updated, queuedForApproval: false, rule, correlationId };
  });

  // ---- Onda 11 / Fase 03: Orquestração dos 6 Agentes na Oportunidade ----
  app.post("/api/opportunities/:id/mission", async (req, reply) => {
    const act = actor(req);
    const id = (req.params as { id: string }).id;
    const correlationId = randomUUID();
    if (act.role !== "owner" && act.role !== "operator" && act.role !== "approver") {
      await audit(act.id, "opportunity.mission.denied", "Opportunity", id, correlationId, "denied", {
        reason: "role insuficiente",
      });
      return reply.code(403).send({ error: "role insuficiente para executar missão comercial" });
    }
    const opp = await opportunities.getOpportunity(id);
    if (!opp) return reply.code(404).send({ error: "oportunidade não encontrada" });

    const budget = await costs.assertBudget();
    if (!budget.allowed) {
      const bStatus = await costs.budgetStatus();
      const approval = await store.createApproval({
        missionId: opp.missionId ?? "mission_budget_override",
        requestedBy: act.id,
        approverRole: "owner",
        action: "budget.limit_override",
        scope: `opportunity:${id}:budget`,
        reason: budget.reason ?? "Execução acima do limite de orçamento configurado",
        correlationId,
        preview: {
          opportunityId: id,
          companyId: opp.companyId,
          reason: budget.reason,
          daily: bStatus.daily,
          monthly: bStatus.monthly,
          correlationId,
        },
      });
      await audit(act.id, "ai.budget_blocked", "Opportunity", id, correlationId, "denied", {
        reason: budget.reason,
        approvalId: approval.id,
      });
      publish(
        "approval.requested.v1",
        correlationId,
        {
          approvalId: approval.id,
          action: "budget.limit_override",
          requestedBy: act.id,
          scope: approval.scope,
          opportunityId: id,
          reason: budget.reason,
        },
        { agentId: "aegis" },
      );
      return reply.code(429).send({
        error: `orçamento de IA excedido: ${budget.reason}`,
        queuedForApproval: true,
        approval,
      });
    }

    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await runOpportunityMission(
        {
          store,
          companies,
          opportunities,
          icpStore,
          offerCatalog,
          // Onda 16/28 (ABS02): agentTask em steps + memória comercial.
          aiGateway,
          memoryStore,
          diagnoseHook: async ({ company, missionId, correlationId: cid }) => {
            const diag = await meridianDiagnose(aiGateway, {
              company: company.razaoSocial,
              source: `scout:${company.fonte}`,
              score: company.score,
              gaps: company.gaps,
              missionId,
              correlationId: cid,
              icp: ICP_HYPOTHESIS,
              approvedClaims: approvedClaimIds(),
            });
            return {
              ...(diag.diagnosis !== undefined ? { diagnosis: diag.diagnosis } : {}),
              ...(diag.justification !== undefined ? { justification: diag.justification } : {}),
              simulated: diag.simulated,
              provider: diag.provider,
              model: diag.model,
              costUnits: diag.simulated ? 2 : 5,
            };
          },
        },
        {
          opportunityId: id,
          requester: act.id,
          correlationId,
          ...(body.forceNew === true ? { forceNew: true } : {}),
          ...(typeof body.icpProfileId === "string" ? { icpProfileId: body.icpProfileId } : {}),
        },
      );
      return {
        ...result,
        mode: aiGateway.status().mode,
        simulated: aiGateway.status().mode === "simulated",
      };
    } catch (e) {
      return reply.code(409).send({ error: (e as Error).message });
    }
  });

  // Exportação autorizada — somente aprovadas por padrão; células sanitizadas contra formula injection.
  app.get("/api/scout/export", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner" && act.role !== "operator") {
      return reply.code(403).send({ error: "exportação restrita a owner/operator" });
    }
    const q = req.query as { reviewStatus?: string };
    const status = q.reviewStatus ?? "approved";
    const page = await companies.listCompanies({ reviewStatus: status as CompanyReviewStatus, pageSize: 5000 });
    const csv = companiesToCsv(page.items);
    await audit(act.id, "scout.export", "Company", status, randomUUID(), "allowed", {
      count: page.items.length, reviewStatus: status,
    });
    reply.header("content-type", "text/csv; charset=utf-8");
    reply.header("content-disposition", `attachment; filename="bgo-scout-${status}-${Date.now()}.csv"`);
    return reply.send(csv);
  });

  // ---- Custos de IA (Onda 10 / G95-G96) ----
  app.get("/api/costs", async (req) => {
    const q = req.query as { missionId?: string; agentId?: string; provider?: string; simulated?: string; from?: string; to?: string; limit?: string; offset?: string };
    const [usage, budget] = await Promise.all([
      costs.usage({
        ...(q.missionId ? { missionId: q.missionId } : {}),
        ...(q.agentId ? { agentId: q.agentId } : {}),
        ...(q.provider ? { provider: q.provider } : {}),
        ...(q.simulated === "true" || q.simulated === "false" ? { simulated: q.simulated === "true" } : {}),
        ...(q.from ? { from: q.from } : {}),
        ...(q.to ? { to: q.to } : {}),
        ...(q.limit ? { limit: Number(q.limit) } : {}),
        ...(q.offset ? { offset: Number(q.offset) } : {}),
      }),
      costs.budgetStatus(),
    ]);
    return {
      usage,
      budget,
      note: "estimatedCost é estimativa por tarifa versionada — nunca valor faturado; billedCost só existe quando informado pelo provedor",
      simulatedDisclaimer: "registros simulated=true são consumo de mock, não despesa real",
    };
  });

  app.get("/api/costs/tariffs", async () => costs.tariffs());

  // ---- NEXUS N11 — alertas proativos de orçamento (hardening onda 18) ----
  // warning ≥80% do teto, critical ≥100% (bloqueio). Sem teto configurado o
  // endpoint responde info honesto em vez de inventar um limite. Registros
  // simulated=true nunca entram nas somas (ver CostLedger.budgetStatus).
  app.get("/api/costs/alerts", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const budget = await costs.budgetStatus();
    type Alert = { level: "info" | "warning" | "critical"; scope: "daily" | "monthly" | "budget"; used: number | null; limit: number | null; percent: number | null; message: string };
    const alerts: Alert[] = [];
    const check = (scope: "daily" | "monthly", used: number, limit: number | null) => {
      if (limit === null) return;
      const percent = limit === 0 ? 100 : Math.round((used / limit) * 1000) / 10;
      if (used >= limit) {
        alerts.push({ level: "critical", scope, used, limit, percent, message: `orçamento ${scope === "daily" ? "diário" : "mensal"} excedido (${used}/${limit} costUnits) — novas inferências reais são bloqueadas` });
      } else if (percent >= 80) {
        alerts.push({ level: "warning", scope, used, limit, percent, message: `orçamento ${scope === "daily" ? "diário" : "mensal"} em ${percent}% do teto (${used}/${limit} costUnits)` });
      }
    };
    check("daily", budget.daily.used, budget.daily.limit);
    check("monthly", budget.monthly.used, budget.monthly.limit);
    if (budget.daily.limit === null && budget.monthly.limit === null) {
      alerts.push({
        level: "info", scope: "budget", used: null, limit: null, percent: null,
        message: "sem teto de orçamento configurado (BGO_BUDGET_DAILY_UNITS/BGO_BUDGET_MONTHLY_UNITS) — alertas proativos desativados; o teto R$ 0 de gasto externo segue valendo no gateway",
      });
    }
    return {
      alerts,
      budget,
      thresholds: { warningPercent: 80, criticalPercent: 100 },
      note: "alertas proativos: warning ≥80%, critical ≥100% do teto; consumo simulado nunca soma no orçamento real",
    };
  });

  app.post("/api/costs/tariffs", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner") return reply.code(403).send({ error: "tarifas restritas a owner" });
    const body = (req.body ?? {}) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" ? Number(v) : NaN);
    const tariff = {
      version: typeof body.version === "string" ? body.version.slice(0, 60) : "",
      provider: typeof body.provider === "string" ? body.provider.slice(0, 60) : "",
      model: typeof body.model === "string" ? body.model.slice(0, 120) : "",
      currency: typeof body.currency === "string" ? body.currency.slice(0, 8) : "USD",
      inputPer1MTokens: num(body.inputPer1MTokens),
      outputPer1MTokens: num(body.outputPer1MTokens),
      active: body.active !== false,
    };
    if (!tariff.version || !tariff.provider || !tariff.model || !Number.isFinite(tariff.inputPer1MTokens) || !Number.isFinite(tariff.outputPer1MTokens)) {
      return reply.code(400).send({ error: "tarifa exige version, provider, model, inputPer1MTokens, outputPer1MTokens" });
    }
    if (tariff.inputPer1MTokens < 0 || tariff.outputPer1MTokens < 0) {
      return reply.code(400).send({ error: "tarifas não podem ser negativas" });
    }
    const created = await costs.addTariff(tariff);
    await audit(act.id, "costs.tariff.create", "AiTariff", created.id, randomUUID(), "allowed", {
      version: created.version, provider: created.provider, model: created.model,
    });
    return reply.code(201).send(created);
  });

  app.post("/api/policy/evaluate", async (req) => {
    return evaluatePolicy(req.body as Parameters<typeof evaluatePolicy>[0]);
  });

  // ---- Demo flow ----
  app.post("/api/demo/run", async (req) => {
    const input = req.body && typeof req.body === "object"
      ? CreateLeadInput.partial().parse(req.body)
      : undefined;
    const result = await runDemoFlow(store, input as Parameters<typeof runDemoFlow>[1]);
    return { ...result, mode: "mock", simulated: true };
  });

  app.get("/api/demo/status", async () => {
    const [pending, missions, leads, drafts, oppsPage, companiesPage] = await Promise.all([
      store.listApprovals("pending"),
      store.listMissions(),
      store.listLeads(),
      store.listDrafts(),
      opportunities.listOpportunities({ pageSize: 1 }),
      companies.listCompanies({ pageSize: 1 }),
    ]);
    return {
      simulated: true,
      persistence: ctx.persistence ?? "memory",
      pendingApprovals: pending.length,
      missions: missions.length,
      leads: leads.length,
      drafts: drafts.length,
      opportunities: oppsPage.total,
      companies: companiesPage.total,
    };
  });

  // ---- Outbox publisher (G53/G71): OutboxPublisher drena eventos
  // persistidos não publicados ao eventBus (SSE) com retry+backoff,
  // baseline sem replay e métricas. At-least-once; consumidores
  // deduplicam por eventId.
  const outboxStore = store as StorePort & {
    listUnpublishedEvents?: (limit?: number) => Promise<OutboxEvent[]>;
    markEventPublished?: (eventId: string) => Promise<void>;
  };
  if (typeof outboxStore.listUnpublishedEvents === "function" && typeof outboxStore.markEventPublished === "function") {
    const publisher = new OutboxPublisher(
      {
        listUnpublishedEvents: (l) => outboxStore.listUnpublishedEvents!(l),
        markEventPublished: (id) => outboxStore.markEventPublished!(id),
      },
      (ev) => {
        eventBus.publish({
          eventType: ev.eventType as Parameters<typeof eventBus.publish>[0]["eventType"],
          workspaceId: ev.workspaceId,
          correlationId: ev.correlationId,
          occurredAt: ev.occurredAt,
          payload: ev.payload,
          ...(ev.missionId !== undefined ? { missionId: ev.missionId } : {}),
          ...(ev.agentId !== undefined ? { agentId: ev.agentId } : {}),
        });
      },
      { onMetric: (name) => { if (name !== "drain") incr(`outbox.${name}`, 1); } },
    );
    publisher.start();
    app.addHook("onClose", async () => { await publisher.stop(); });
  }

  // ================= Onda 19 — Cadência comercial supervisionada (ABS03) =================
  // Estados: pending → drafted → approved → scheduled. Nenhum rascunho sai
  // sem `approved`; opt-out bloqueia até o rascunho; o vencimento respeita
  // quiet hours e o job BullMQ sobrevive a restart (fila bgo-cadence).
  function requireOperatorRole(req: FastifyRequest, reply: FastifyReply): boolean {
    const role = actor(req).role;
    if (role !== "owner" && role !== "operator" && role !== "approver") {
      void reply.code(403).send({ error: "papel insuficiente (owner/operator/approver)" });
      return false;
    }
    return true;
  }

  /** Valida windowPolicy do body (parcial; o resto usa o padrão). */
  function parseWindowPolicy(
    raw: Record<string, unknown> | undefined,
  ): { ok: true; value?: import("@bgo/commercial").CadenceWindowPolicy } | { ok: false; error: string } {
    if (raw === undefined) return { ok: true };
    const hour = (v: unknown): number | undefined =>
      typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 23 ? v : undefined;
    const start = raw.quietStartHour === undefined ? 20 : hour(raw.quietStartHour);
    const end = raw.quietEndHour === undefined ? 8 : hour(raw.quietEndHour);
    if (start === undefined || end === undefined) {
      return { ok: false, error: "windowPolicy.quietStartHour/quietEndHour devem ser inteiros 0–23" };
    }
    if (raw.timezone !== undefined && typeof raw.timezone !== "string") {
      return { ok: false, error: "windowPolicy.timezone deve ser string IANA" };
    }
    if (raw.businessDaysOnly !== undefined && typeof raw.businessDaysOnly !== "boolean") {
      return { ok: false, error: "windowPolicy.businessDaysOnly deve ser boolean" };
    }
    return {
      ok: true,
      value: {
        timezone: typeof raw.timezone === "string" ? raw.timezone : "America/Sao_Paulo",
        quietStartHour: start,
        quietEndHour: end,
        businessDaysOnly: typeof raw.businessDaysOnly === "boolean" ? raw.businessDaysOnly : true,
      },
    };
  }

  app.post("/api/opportunities/:id/cadence", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const opp = await opportunities.getOpportunity((req.params as { id: string }).id);
    if (!opp) return reply.code(404).send({ error: "oportunidade não encontrada" });
    const correlationId = randomUUID();
    const body = (req.body ?? {}) as { windowPolicy?: Record<string, unknown> };
    const policy = parseWindowPolicy(body.windowPolicy);
    if (!policy.ok) return reply.code(400).send({ error: policy.error });
    const cadence = await cadenceStore.enroll({
      workspaceId: wsId,
      opportunityId: opp.id,
      ...(opp.leadId !== undefined ? { leadId: opp.leadId } : {}),
      ...(policy.value !== undefined ? { windowPolicy: policy.value } : {}),
    });
    await audit(actor(req).id, "cadence.enroll", "Cadence", cadence.id, correlationId, "allowed", { opportunityId: opp.id });
    return reply.code(201).send(cadence);
  });

  app.get("/api/opportunities/:id/cadence", async (req, reply) => {
    const cadence = await cadenceStore.getByOpportunity((req.params as { id: string }).id);
    if (!cadence) return reply.code(404).send({ error: "cadência não encontrada para esta oportunidade" });
    return cadence;
  });

  app.post("/api/opportunities/:id/cadence/draft", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const cadence = await cadenceStore.getByOpportunity((req.params as { id: string }).id);
    if (!cadence) return reply.code(404).send({ error: "cadência não encontrada para esta oportunidade" });
    // Opt-out bloqueia até o rascunho: titular suprimido ou cadência suprimida.
    const suppressedLead =
      cadence.leadId !== undefined ? (await store.getLead(cadence.leadId).catch(() => undefined))?.suppressedAt !== undefined : false;
    if (suppressedLead || cadence.state === "suppressed") {
      await timelineStore.append({
        workspaceId: wsId,
        opportunityId: cadence.opportunityId,
        ...(cadence.leadId !== undefined ? { leadId: cadence.leadId } : {}),
        kind: "followup_blocked",
        actor: actor(req).id,
        details: { reason: "titular suprimido (opt-out)", cadenceId: cadence.id },
        correlationId,
      });
      await audit(actor(req).id, "cadence.draft", "Cadence", cadence.id, correlationId, "denied", { reason: "opt-out" });
      return reply.code(409).send({ error: "rascunho bloqueado: titular suprimido (opt-out)" });
    }
    try {
      const updated = await cadenceStore.transition(cadence.id, "drafted");
      await timelineStore.append({
        workspaceId: wsId,
        opportunityId: cadence.opportunityId,
        ...(cadence.leadId !== undefined ? { leadId: cadence.leadId } : {}),
        kind: "draft_created",
        actor: actor(req).id,
        details: { cadenceId: cadence.id },
        correlationId,
      });
      await audit(actor(req).id, "cadence.draft", "Cadence", cadence.id, correlationId, "allowed", {});
      return updated;
    } catch (e) {
      return reply.code(409).send({ error: (e as Error).message });
    }
  });

  app.post("/api/opportunities/:id/cadence/approve", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const cadence = await cadenceStore.getByOpportunity((req.params as { id: string }).id);
    if (!cadence) return reply.code(404).send({ error: "cadência não encontrada para esta oportunidade" });
    try {
      const updated = await cadenceStore.transition(cadence.id, "approved");
      await timelineStore.append({
        workspaceId: wsId,
        opportunityId: cadence.opportunityId,
        ...(cadence.leadId !== undefined ? { leadId: cadence.leadId } : {}),
        kind: "draft_approved",
        actor: actor(req).id,
        details: { cadenceId: cadence.id },
        correlationId,
      });
      await audit(actor(req).id, "cadence.approve", "Cadence", cadence.id, correlationId, "allowed", {});
      return updated;
    } catch (e) {
      return reply.code(409).send({ error: (e as Error).message });
    }
  });

  app.post("/api/opportunities/:id/cadence/schedule", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const cadence = await cadenceStore.getByOpportunity((req.params as { id: string }).id);
    if (!cadence) return reply.code(404).send({ error: "cadência não encontrada para esta oportunidade" });
    if (cadence.state !== "approved") {
      return reply.code(409).send({ error: `agendamento exige estado approved (atual: ${cadence.state})` });
    }
    if (!ctx.cadenceQueue) {
      return reply.code(503).send({ error: "fila de cadência indisponível (sem Redis)" });
    }
    // Consentimento exigido antes de qualquer contato futuro.
    if (cadence.leadId !== undefined) {
      const gate = await requireConsentForChannel(consentStore, wsId, cadence.leadId, "email");
      if (!gate.ok) {
        await timelineStore.append({
          workspaceId: wsId,
          opportunityId: cadence.opportunityId,
          leadId: cadence.leadId,
          kind: "followup_blocked",
          actor: actor(req).id,
          details: { reason: gate.reason, cadenceId: cadence.id },
          correlationId,
        });
        await audit(actor(req).id, "cadence.schedule", "Cadence", cadence.id, correlationId, "denied", { reason: gate.reason });
        return reply.code(409).send({ error: `agendamento bloqueado: ${gate.reason}` });
      }
    }
    const body = (req.body ?? {}) as { followUpAt?: string };
    const requested = body.followUpAt !== undefined ? new Date(body.followUpAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
    if (Number.isNaN(requested.getTime())) return reply.code(400).send({ error: "followUpAt inválido" });
    const allowed = nextAllowedTime(requested, cadence.windowPolicy);
    const delayMs = allowed.getTime() - Date.now();
    const { jobId } = await ctx.cadenceQueue.scheduleFollowUp(
      {
        cadenceId: cadence.id,
        opportunityId: cadence.opportunityId,
        ...(cadence.leadId !== undefined ? { leadId: cadence.leadId } : {}),
        correlationId,
        nextFollowUpAt: allowed.toISOString(),
      },
      delayMs,
    );
    const updated = await cadenceStore.transition(cadence.id, "scheduled", {
      nextFollowUpAt: allowed.toISOString(),
      jobId,
    });
    await timelineStore.append({
      workspaceId: wsId,
      opportunityId: cadence.opportunityId,
      ...(cadence.leadId !== undefined ? { leadId: cadence.leadId } : {}),
      kind: "followup_scheduled",
      actor: actor(req).id,
      details: { cadenceId: cadence.id, jobId, nextFollowUpAt: allowed.toISOString() },
      correlationId,
    });
    await audit(actor(req).id, "cadence.schedule", "Cadence", cadence.id, correlationId, "allowed", { jobId });
    return updated;
  });

  app.post("/api/opportunities/:id/cadence/cancel-schedule", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const cadence = await cadenceStore.getByOpportunity((req.params as { id: string }).id);
    if (!cadence) return reply.code(404).send({ error: "cadência não encontrada para esta oportunidade" });
    if (cadence.state !== "scheduled") {
      return reply.code(409).send({ error: `cancelamento exige estado scheduled (atual: ${cadence.state})` });
    }
    if (ctx.cadenceQueue && cadence.jobId) await ctx.cadenceQueue.cancelScheduled(cadence.jobId).catch(() => undefined);
    const updated = await cadenceStore.transition(cadence.id, "pending");
    await audit(actor(req).id, "cadence.cancel_schedule", "Cadence", cadence.id, correlationId, "allowed", {});
    return updated;
  });

  app.post("/api/leads/:id/opt-out", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    const updated = await store.updateLead(lead.id, { status: "suppressed", suppressedAt: new Date().toISOString() });
    // Propagação: revoga o consentimento em todos os canais...
    for (const channel of CONSENT_CHANNELS) {
      await consentStore.record({
        workspaceId: wsId,
        leadId: lead.id,
        channel,
        granted: false,
        provenance: { source: "opt-out", actor: actor(req).id, legalBasis: "consentimento", at: new Date().toISOString() },
      });
    }
    // ...e suprime (cancelando jobs agendados) as cadências do titular.
    const opps = await opportunitiesOfLead(lead.id);
    let suppressedCadences = 0;
    for (const opp of opps) {
      const cadence = await cadenceStore.getByOpportunity(opp.id);
      if (!cadence || cadence.state === "suppressed" || cadence.state === "completed") continue;
      if (cadence.state === "scheduled" && ctx.cadenceQueue && cadence.jobId) {
        await ctx.cadenceQueue.cancelScheduled(cadence.jobId).catch(() => undefined);
      }
      await cadenceStore.transition(cadence.id, "suppressed");
      suppressedCadences += 1;
    }
    await timelineStore.append({
      workspaceId: wsId,
      leadId: lead.id,
      kind: "opt-out",
      actor: actor(req).id,
      details: { suppressedCadences },
      correlationId,
    });
    await audit(actor(req).id, "privacy.opt_out", "Lead", lead.id, correlationId, "allowed", { suppressedCadences });
    return { lead: updated, suppressedCadences };
  });

  app.get("/api/cadence/report", async (req) => {
    const query = (req.query ?? {}) as { week?: string };
    const weekStart = query.week !== undefined ? new Date(`${query.week}T00:00:00.000Z`) : mondayOfWeek(new Date());
    if (Number.isNaN(weekStart.getTime())) throw new Error("parâmetro week inválido (use YYYY-MM-DD)");
    const cadences = await cadenceStore.list(wsId);
    const events = await timelineStore.listAll(wsId);
    return buildWeeklyCadenceReport(
      cadences,
      events.map((e) => ({ kind: e.kind, occurredAt: e.occurredAt })),
      weekStart,
    );
  });

  // ABS04 (Onda 21/22): lista de cadências do workspace — a UI usa esta
  // rota única em vez de um GET por oportunidade (que devolvia 404 para
  // cada oportunidade sem cadência e poluía o console do navegador).
  app.get("/api/cadences", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    return { cadences: await cadenceStore.list(wsId) };
  });

  // ================= Onda 20 — Timeline + direitos do titular (LGPD) (ABS03) =================
  app.get("/api/opportunities/:id/timeline", async (req, reply) => {
    const opp = await opportunities.getOpportunity((req.params as { id: string }).id);
    if (!opp) return reply.code(404).send({ error: "oportunidade não encontrada" });
    return { opportunityId: opp.id, events: await timelineStore.listByOpportunity(wsId, opp.id) };
  });

  app.get("/api/leads/:id/timeline", async (req, reply) => {
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    return { leadId: lead.id, events: await timelineStore.listByLead(wsId, lead.id) };
  });

  app.get("/api/privacy/leads/:id/export", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    const opps = await opportunitiesOfLead(lead.id);
    const memories = (
      await Promise.all(opps.map((o) => memoryStore.get(o.id)))
    ).filter((m): m is NonNullable<typeof m> => m !== undefined);
    const embeddings = await subjectEmbeddingEntries(lead, opps, memories);
    const exp = buildSubjectExport({
      lead,
      opportunities: opps,
      opportunityMemory: memories,
      embeddings,
      consents: await consentStore.listByLead(wsId, lead.id),
      timeline: await timelineStore.listByLead(wsId, lead.id),
    });
    await timelineStore.append({
      workspaceId: wsId,
      leadId: lead.id,
      kind: "export",
      actor: actor(req).id,
      details: { counts: exp.counts },
      correlationId,
    });
    await audit(actor(req).id, "privacy.export", "Lead", lead.id, correlationId, "allowed", { ...exp.counts });
    return exp;
  });

  app.patch("/api/privacy/leads/:id", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    const body = (req.body ?? {}) as Record<string, unknown>;
    const checked = validateCorrectionPatch(body);
    if (!checked.ok) return reply.code(400).send({ error: checked.error });
    const updated = await store.updateLead(lead.id, checked.patch);
    await timelineStore.append({
      workspaceId: wsId,
      leadId: lead.id,
      kind: "correction",
      actor: actor(req).id,
      details: { fields: Object.keys(checked.patch) },
      correlationId,
    });
    await audit(actor(req).id, "privacy.correction", "Lead", lead.id, correlationId, "allowed", { fields: Object.keys(checked.patch) });
    return updated;
  });

  app.delete("/api/privacy/leads/:id", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner") {
      await audit(act.id, "privacy.deletion", "Lead", (req.params as { id: string }).id, randomUUID(), "denied", { role: act.role });
      return reply.code(403).send({ error: "exclusão do titular exige papel owner" });
    }
    const correlationId = randomUUID();
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    const opps = await opportunitiesOfLead(lead.id);
    const memories = (
      await Promise.all(opps.map((o) => memoryStore.get(o.id)))
    ).filter((m): m is NonNullable<typeof m> => m !== undefined);
    const embeddings = await subjectEmbeddingEntries(lead, opps, memories);
    // Apaga memória e embeddings do titular; a timeline/auditoria append-only
    // é PRESERVADA (com PII redigida na escrita) — base legal de auditoria.
    let deletedMemory = 0;
    for (const opp of opps) {
      if (await memoryStore.delete(opp.id)) deletedMemory += 1;
    }
    let deletedEmbeddings = 0;
    for (const entry of embeddings) {
      if (await embeddingCache.delete(entry.key)) deletedEmbeddings += 1;
    }
    const anonymized = await store.updateLead(lead.id, anonymizeLeadPatch());
    await timelineStore.append({
      workspaceId: wsId,
      leadId: lead.id,
      kind: "deletion",
      actor: act.id,
      details: { deletedMemory, deletedEmbeddings, auditPreserved: true },
      correlationId,
    });
    await audit(act.id, "privacy.deletion", "Lead", lead.id, correlationId, "allowed", { deletedMemory, deletedEmbeddings });
    return { lead: anonymized, deleted: { opportunities: opps.length, memory: deletedMemory, embeddings: deletedEmbeddings } };
  });

  app.post("/api/privacy/leads/:id/consent", async (req, reply) => {
    if (!requireOperatorRole(req, reply)) return;
    const correlationId = randomUUID();
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    const body = (req.body ?? {}) as { channel?: string; granted?: boolean; legalBasis?: string; source?: string };
    if (typeof body.channel !== "string" || !(CONSENT_CHANNELS as readonly string[]).includes(body.channel)) {
      return reply.code(400).send({ error: `channel deve ser um de: ${CONSENT_CHANNELS.join(", ")}` });
    }
    if (typeof body.granted !== "boolean") return reply.code(400).send({ error: "granted deve ser boolean" });
    const channel = body.channel as ConsentChannel;
    const rec = await consentStore.record({
      workspaceId: wsId,
      leadId: lead.id,
      channel,
      granted: body.granted,
      provenance: {
        source: typeof body.source === "string" && body.source ? body.source.slice(0, 120) : "api-consentimento",
        actor: actor(req).id,
        legalBasis: typeof body.legalBasis === "string" && body.legalBasis ? body.legalBasis.slice(0, 120) : "consentimento",
        at: new Date().toISOString(),
      },
    });
    await timelineStore.append({
      workspaceId: wsId,
      leadId: lead.id,
      kind: body.granted ? "consent_granted" : "consent_revoked",
      actor: actor(req).id,
      details: { channel },
      correlationId,
    });
    await audit(actor(req).id, "privacy.consent", "Lead", lead.id, correlationId, "allowed", { channel, granted: body.granted });
    return reply.code(201).send(rec);
  });

  app.get("/api/privacy/leads/:id/consent", async (req, reply) => {
    const lead = await store.getLead((req.params as { id: string }).id);
    if (!lead) return reply.code(404).send({ error: "lead não encontrado" });
    const history = await consentStore.listByLead(wsId, lead.id);
    const latest: Partial<Record<ConsentChannel, (typeof history)[number]>> = {};
    for (const channel of CONSENT_CHANNELS) {
      const rec = await consentStore.latest(wsId, lead.id, channel);
      if (rec) latest[channel] = rec;
    }
    return { leadId: lead.id, latest, history };
  });

  app.get("/api/privacy/retention", async () => {
    return { policies: await retentionStore.list(wsId) };
  });

  app.put("/api/privacy/retention", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner") {
      await audit(act.id, "privacy.retention", "RetentionPolicy", "n/a", randomUUID(), "denied", { role: act.role });
      return reply.code(403).send({ error: "retenção exige papel owner" });
    }
    const body = (req.body ?? {}) as { dataType?: string; retentionDays?: number | null };
    const validTypes: readonly string[] = ["lead", "opportunity-memory", "embedding", "timeline", "consent"];
    if (typeof body.dataType !== "string" || !validTypes.includes(body.dataType)) {
      return reply.code(400).send({ error: `dataType deve ser um de: ${validTypes.join(", ")}` });
    }
    if (body.retentionDays !== null && (typeof body.retentionDays !== "number" || !Number.isInteger(body.retentionDays) || body.retentionDays < 0)) {
      return reply.code(400).send({ error: "retentionDays deve ser inteiro >= 0 ou null (retenção legal)" });
    }
    const policy = await retentionStore.set(wsId, body.dataType as RetentionDataType, body.retentionDays ?? null);
    await audit(act.id, "privacy.retention", "RetentionPolicy", body.dataType, randomUUID(), "allowed", { retentionDays: policy.retentionDays });
    return policy;
  });

  app.post("/api/privacy/purge", async (req, reply) => {
    const act = actor(req);
    if (act.role !== "owner") {
      await audit(act.id, "privacy.purge", "PurgeRecord", "n/a", randomUUID(), "denied", { role: act.role });
      return reply.code(403).send({ error: "purge exige papel owner" });
    }
    const result = await purgeExpired({
      workspaceId: wsId,
      actor: act.id,
      retention: retentionStore,
      purgeStore,
      memoryStore,
      embeddingCache,
      listLeads: () => store.listLeads(),
      anonymizeLead: async (leadId: string) => {
        const lead = await store.getLead(leadId);
        if (lead) await store.updateLead(leadId, anonymizeLeadPatch());
      },
    });
    await audit(act.id, "privacy.purge", "PurgeRecord", "retencao-expirada", randomUUID(), "allowed", {
      purged: result.purged,
      skippedLegalHold: result.skippedLegalHold,
    });
    return result;
  });

  app.get("/api/privacy/purges", async () => {
    return { purges: await purgeStore.list(wsId) };
  });

  // ================= ABS05 — Ondas 23–27 =================
  // Onda 23 (T01) — fonte CNPJ aberta: registro + filtros server-side.
  // O conector está PLANEJADO (sem ingestão real nesta missão); a rota
  // aplica os filtros e o dedup sobre linhas FORNECIDAS pelo chamador
  // (amostra sintética), sem baixar a base.
  app.get("/api/cnpj/source", async () => CNPJ_SOURCE_REGISTRY);

  app.post("/api/cnpj/filter", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const body = (req.body ?? {}) as { filter?: CnpjServerFilter; rows?: { cnpj: string; razaoSocial: string; cnae: string; situacao: string; municipio: string; uf: string }[]; existingCnpjs?: string[] };
    const filter: CnpjServerFilter = body.filter ?? {};
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length > 1000) return reply.code(400).send({ error: "amostra limitada a 1000 linhas por chamada" });
    const existing = new Set(body.existingCnpjs ?? []);
    const { matched, scanned, duplicates } = filterAndDedupCnpjRows(rows, filter, existing);
    return {
      mode: CNPJ_SOURCE_REGISTRY.mode,
      sourceId: CNPJ_SOURCE_REGISTRY.id,
      cutoffMonth: CNPJ_SOURCE_REGISTRY.cutoffMonth,
      filter,
      scanned,
      matched: matched.length,
      duplicatesSkipped: duplicates,
      rows: matched,
      provenance: { sourceId: CNPJ_SOURCE_REGISTRY.id, cutoffMonth: CNPJ_SOURCE_REGISTRY.cutoffMonth, filter },
    };
  });

  // Onda 24 (T02) — biblioteca de claims e templates; Beacon monta rascunho.
  app.get("/api/claims", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    return { claims: await claimsLibrary.listClaims(wsId) };
  });

  app.post("/api/claims", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { claimKey?: string; text?: string; category?: string; evidenceUrl?: string };
    if (!b.claimKey || !b.text || !b.category) return reply.code(400).send({ error: "claimKey, text e category são obrigatórios" });
    try {
      const claim = await claimsLibrary.createClaim({ workspaceId: wsId, claimKey: b.claimKey, text: b.text, category: b.category, ...(b.evidenceUrl ? { evidenceUrl: b.evidenceUrl } : {}), createdBy: actor.id });
      return reply.code(201).send(claim);
    } catch (e) {
      return reply.code(409).send({ error: (e as Error).message });
    }
  });

  app.post("/api/claims/:key/transition", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const key = (req.params as { key: string }).key;
    const b = (req.body ?? {}) as { to?: string; reason?: string };
    const to = b.to as "draft" | "review" | "approved" | "rejected" | undefined;
    if (!to || !["draft", "review", "approved", "rejected"].includes(to)) return reply.code(400).send({ error: "to deve ser draft|review|approved|rejected" });
    try {
      return await claimsLibrary.transitionClaim({ workspaceId: wsId, claimKey: key, to, actor: actor.id, ...(b.reason ? { reason: b.reason } : {}) });
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.post("/api/claims/:key/update", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const key = (req.params as { key: string }).key;
    const b = (req.body ?? {}) as { text?: string; evidenceUrl?: string };
    if (!b.text) return reply.code(400).send({ error: "text é obrigatório" });
    try {
      return await claimsLibrary.updateClaim({ workspaceId: wsId, claimKey: key, text: b.text, updatedBy: actor.id, ...(b.evidenceUrl !== undefined ? { evidenceUrl: b.evidenceUrl } : {}) });
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.get("/api/templates", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    return { templates: await claimsLibrary.listTemplates(wsId) };
  });

  app.post("/api/templates", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { templateKey?: string; personaId?: string; offerId?: string; channel?: string; subject?: string; body?: string; claimKeys?: string[] };
    if (!b.templateKey || !b.personaId || !b.offerId || !b.channel || !b.body || !Array.isArray(b.claimKeys)) {
      return reply.code(400).send({ error: "templateKey, personaId, offerId, channel, body e claimKeys são obrigatórios" });
    }
    if (!["email", "whatsapp", "phone"].includes(b.channel)) return reply.code(400).send({ error: "channel deve ser email|whatsapp|phone" });
    try {
      const t = await claimsLibrary.createTemplate({
        workspaceId: wsId, templateKey: b.templateKey, personaId: b.personaId, offerId: b.offerId,
        channel: b.channel as "email" | "whatsapp" | "phone",
        ...(b.subject ? { subject: b.subject } : {}), body: b.body, claimKeys: b.claimKeys, createdBy: actor.id,
      });
      return reply.code(201).send(t);
    } catch (e) {
      return reply.code(409).send({ error: (e as Error).message });
    }
  });

  app.post("/api/templates/:key/transition", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const key = (req.params as { key: string }).key;
    const b = (req.body ?? {}) as { to?: string };
    const to = b.to as "draft" | "review" | "approved" | "rejected" | undefined;
    if (!to || !["draft", "review", "approved", "rejected"].includes(to)) return reply.code(400).send({ error: "to deve ser draft|review|approved|rejected" });
    try {
      return await claimsLibrary.transitionTemplate({ workspaceId: wsId, templateKey: key, to, actor: actor.id });
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.get("/api/templates/:key/diff", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const key = (req.params as { key: string }).key;
    const q = req.query as { fromVersion?: string; toVersion?: string };
    const t = await claimsLibrary.getTemplate(wsId, key);
    if (!t) return reply.code(404).send({ error: "template não encontrado" });
    const fromV = Number(q.fromVersion ?? 1);
    const toV = Number(q.toVersion ?? t.version);
    const versions = [...t.history, { ...t, history: undefined } as unknown as typeof t];
    const from = versions.find((v) => v.version === fromV);
    const to = versions.find((v) => v.version === toV);
    if (!from || !to) return reply.code(404).send({ error: `versão não encontrada (disponíveis: ${versions.map((v) => v.version).join(", ")})` });
    return { templateKey: key, fromVersion: fromV, toVersion: toV, diff: diffTemplateVersions(from.body, to.body) };
  });

  app.post("/api/beacon/draft", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { opportunityId?: string; templateKey?: string; dossier?: Record<string, string> };
    if (!b.opportunityId || !b.templateKey || typeof b.dossier !== "object" || b.dossier === null) {
      return reply.code(400).send({ error: "opportunityId, templateKey e dossier são obrigatórios" });
    }
    try {
      const draft = await claimsLibrary.buildBeaconDraft({ workspaceId: wsId, opportunityId: b.opportunityId, templateKey: b.templateKey, dossier: b.dossier, createdBy: actor.id });
      return reply.code(201).send(draft);
    } catch (e) {
      return reply.code(422).send({ error: (e as Error).message });
    }
  });

  // Onda 25 (T03) — enriquecimento: verificação de domínio + completude.
  app.post("/api/enrichment/verify-domain", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { domain?: string; allowUnsafe?: boolean };
    if (!b.domain) return reply.code(400).send({ error: "domain é obrigatório" });
    if (b.allowUnsafe === true) {
      return reply.code(403).send({ error: "allowUnsafe exige autorização explícita fora desta missão (modo seguro apenas)" });
    }
    return verifyDomain(b.domain);
  });

  app.post("/api/enrichment/dossier", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { dossier?: Record<string, unknown>; verifiedFields?: string[]; inferredFields?: string[] };
    if (typeof b.dossier !== "object" || b.dossier === null) return reply.code(400).send({ error: "dossier é obrigatório" });
    const allFields = DOSSIER_COMPLETENESS_FIELDS.map((f) => f.field);
    const confidence = buildConfidenceMap({
      verifiedFields: b.verifiedFields ?? [],
      inferredFields: b.inferredFields ?? [],
      allFields,
    });
    const completeness = dossierCompleteness(b.dossier);
    return { ...exportDossierWithConfidence({ dossier: b.dossier, confidence }), _completeness: completeness };
  });

  // Onda 26 (T04) — canais supervisionados (dry-run real, sem envio).
  app.post("/api/channels/approvals", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { channel?: string; recipient?: string; preview?: string; subject?: string; templateKey?: string; templateVersion?: number; claimKeys?: string[] };
    if (!b.channel || !b.recipient || !b.preview || !b.templateKey || typeof b.templateVersion !== "number" || !Array.isArray(b.claimKeys)) {
      return reply.code(400).send({ error: "channel, recipient, preview, templateKey, templateVersion e claimKeys são obrigatórios" });
    }
    if (!["email", "whatsapp"].includes(b.channel)) return reply.code(400).send({ error: "channel deve ser email|whatsapp" });
    const a = await channels.requestApproval({
      workspaceId: wsId, channel: b.channel as "email" | "whatsapp", recipient: b.recipient, preview: b.preview,
      ...(b.subject ? { subject: b.subject } : {}), templateKey: b.templateKey, templateVersion: b.templateVersion,
      claimKeys: b.claimKeys, requestedBy: actor.id,
    });
    return reply.code(201).send(a);
  });

  app.post("/api/channels/approvals/:id/decide", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const id = (req.params as { id: string }).id;
    const b = (req.body ?? {}) as { decision?: string; reason?: string };
    if (b.decision !== "approved" && b.decision !== "rejected") return reply.code(400).send({ error: "decision deve ser approved|rejected" });
    try {
      return await channels.decideApproval({ workspaceId: wsId, approvalId: id, decision: b.decision, decidedBy: actor.id, ...(b.reason ? { reason: b.reason } : {}) });
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.post("/api/channels/email/dry-run", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { approvalId?: string; from?: string; to?: string; subject?: string; textBody?: string };
    if (!b.approvalId || !b.from || !b.to || !b.subject || !b.textBody) return reply.code(400).send({ error: "approvalId, from, to, subject e textBody são obrigatórios" });
    return channels.emailDryRun({ workspaceId: wsId, approvalId: b.approvalId, from: b.from, to: b.to, subject: b.subject, textBody: b.textBody, requestedBy: actor.id });
  });

  app.post("/api/channels/whatsapp/dry-run", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { approvalId?: string; to?: string; templateName?: string; parameters?: Record<string, string> };
    if (!b.approvalId || !b.to || !b.templateName || typeof b.parameters !== "object" || b.parameters === null) {
      return reply.code(400).send({ error: "approvalId, to, templateName e parameters são obrigatórios" });
    }
    return channels.whatsappDryRun({ workspaceId: wsId, approvalId: b.approvalId, to: b.to, templateName: b.templateName, parameters: b.parameters });
  });

  app.get("/api/channels/dry-runs", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    return { dryRuns: await channels.listDryRuns(wsId) };
  });

  app.post("/api/channels/suppressions", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const b = (req.body ?? {}) as { recipient?: string };
    if (!b.recipient) return reply.code(400).send({ error: "recipient é obrigatório" });
    await channels.addGlobalSuppression(b.recipient);
    return { suppressed: b.recipient.toLowerCase() };
  });

  // Onda 27 parcial (T06) — observabilidade: dashboard + alertas + workers.
  // ABS06-T02 — contagens REAIS por fila dedicada (antes: `import` carregava
  // as contagens de todos os jobs e `ia`/`outreach` eram zeros fixos).
  app.get("/api/ops/dashboard", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const byQueue = ctx.queue?.countsByQueue ? await ctx.queue.countsByQueue().catch(() => null) : null;
    const counts = ctx.queue && !byQueue ? await ctx.queue.counts().catch(() => null) : null;
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const snapshots: QueueSnapshot[] = (["import", "ia", "outreach"] as const).map((q) => ({
      queue: q,
      waiting: byQueue?.[q]?.main.waiting ?? (q === "import" ? (counts?.main.waiting ?? 0) : 0),
      active: byQueue?.[q]?.main.active ?? (q === "import" ? (counts?.main.active ?? 0) : 0),
      failed: byQueue?.[q]?.main.failed ?? (q === "import" ? (counts?.main.failed ?? 0) : 0),
      oldestWaitingAgeMs: null,
      oldestActiveAgeMs: null,
    }));
    return buildOpsDashboard({ snapshots, metrics: opsMetrics, dayStartIso: dayStart.toISOString() });
  });

  app.get("/api/ops/alerts", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const q = req.query as { budgetUsageRatio?: string; dailyBudgetUnits?: string };
    const ratio = q.budgetUsageRatio !== undefined ? Number(q.budgetUsageRatio) : null;
    const budget = q.dailyBudgetUnits !== undefined ? Number(q.dailyBudgetUnits) : null;
    const errorRates: Record<string, { errorRate: number | null; total: number }> = {};
    for (const [provider, stats] of Object.entries(opsMetrics.errorRateByProvider())) {
      errorRates[provider] = { errorRate: stats.errorRate, total: stats.total };
    }
    return {
      alerts: evaluateAlerts({
        budgetUsageRatio: Number.isFinite(ratio) ? ratio : null,
        dailyBudgetUnits: Number.isFinite(budget) ? budget : null,
        providerErrorRates: errorRates,
        snapshots: (["import", "ia", "outreach"] as const).map((queue) => ({ queue, waiting: 0, active: 0, failed: 0, oldestWaitingAgeMs: null, oldestActiveAgeMs: null })),
      }),
      generatedAt: new Date().toISOString(),
    };
  });

  app.get("/api/ops/workers", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    const config = resolveWorkerPoolConfig(process.env as Record<string, string | undefined>);
    return { config, errors: validateWorkerPoolConfig(config), queueConfigured: Boolean(ctx.queue) };
  });

  // ABS05-T05 — política e backend do rate limiting centralizado.
  app.get("/api/ops/rate-limit", async (req, reply) => {
    const actor = await requireAuth(req, reply);
    if (!actor) return;
    return {
      backend: centralLimiter.backendName,
      lastBackendError: centralLimiter.lastError,
      policies: CENTRAL_RATE_LIMIT_POLICIES,
    };
  });

  return app;
}
