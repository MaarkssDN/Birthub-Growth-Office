/**
 * AURORA A08 — warm-up do cache do redis-memory-server.
 *
 * Problema: `tests/queue/bullmq.test.ts` e `tests/worker/persistent.test.ts`
 * fazem `new RedisMemoryServer(...).start()` no `beforeAll`, e o pacote
 * BAIXA o Redis (23,4 MB) quando o binário não está em cache. Neste VM o
 * download é lento (~150 KB/s) e estoura os timeouts dos hooks (60 s / 120 s)
 * — as 9 provas desses 2 arquivos não chegam a executar. É falha de
 * ambiente (rede lenta + cache vazio), não regressão de código: a GENESIS
 * rodou verde com o binário em cache (0 linhas "Downloading Redis" no
 * `g04/test-final.log`).
 *
 * Este script usa o PRÓPRIO pacote para baixar/extrair o binário uma vez
 * (sem timeout de hook), deixando o cache pronto para a suíte. Não altera
 * nenhum teste nem o código do produto.
 * Uso: node evidencias/aurora/a08/redis-warmup.mjs
 */
import { RedisMemoryServer } from "redis-memory-server";

const redis = new RedisMemoryServer({ instance: { port: 6399, ip: "127.0.0.1" } });
console.log("iniciando RedisMemoryServer (download do binário se necessário)...");
await redis.start();
console.log("Redis no ar em", await redis.getConnectionOptions?.() ?? "6399");
await redis.stop();
console.log("warm-up OK — binário em cache para os testes.");
