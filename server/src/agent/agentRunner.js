// Generic tool-calling loop: Gemini decides every step; tools are reached only through MCP.
//
//   model turn → function calls? → (hooks) → MCP callTool → after-tool hook → back to model
//   ...until the model answers in text or a limit is hit.
//
// `context` (userId, searchId, ...) is injected by the backend into hooks only. It is never
// sent to the model, and tool arguments from the model cannot override it.
import { ai, GEMINI_MODEL, toAiError } from '../services/gemini.service.js';
import {
  buildToolConfig,
  getFinalText,
  getFunctionCalls,
  getModelContent,
  toFunctionDeclarations,
  toFunctionResponseContent,
} from './toolAdapter.js';
import { parseToolResult } from './mcpClient.js';

const DEFAULT_LIMITS = { maxToolCalls: 15, timeoutMs: 120_000, maxTurns: 10, toolConcurrency: 2 };

// Runs async fn over items with at most `limit` in flight, preserving order.
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * @returns {Promise<{ status: 'completed'|'limit'|'cancelled'|'timeout', stopReason?: string,
 *                     finalText: string, toolCalls: number, turns: number }>}
 */
export async function runAgent({ systemPrompt, userPrompt, registry, limits = {}, signal, context = {}, hooks = {} }) {
  const cfg = { ...DEFAULT_LIMITS, ...limits };
  const timeoutSignal = AbortSignal.timeout(cfg.timeoutMs);
  const runSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  const declarations = toFunctionDeclarations(registry.tools);
  const contents = [{ role: 'user', parts: [{ text: userPrompt }] }];
  let toolCalls = 0;
  let turns = 0;

  const stopped = (finalText = '') => ({
    status: signal?.aborted ? 'cancelled' : 'timeout',
    stopReason: signal?.aborted ? 'Cancelled by the user' : `Time limit of ${Math.round(cfg.timeoutMs / 1000)}s reached`,
    finalText,
    toolCalls,
    turns,
  });
  const limitReached = (stopReason) => ({ status: 'limit', stopReason, finalText: '', toolCalls, turns });

  while (true) {
    if (runSignal.aborted) return stopped();
    if (turns >= cfg.maxTurns) return limitReached(`Reached ${cfg.maxTurns} model turns`);
    turns += 1;

    let response;
    try {
      response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: { systemInstruction: systemPrompt, temperature: 0.4, abortSignal: runSignal, ...buildToolConfig(declarations) },
      });
    } catch (err) {
      if (runSignal.aborted) return stopped();
      throw toAiError(err);
    }
    if (runSignal.aborted) return stopped(); // cancelled/timed out while waiting for the model

    const calls = getFunctionCalls(response);
    if (calls.length === 0) {
      return { status: 'completed', finalText: getFinalText(response), toolCalls, turns };
    }

    contents.push(getModelContent(response));
    const turnDecision = (await hooks.onModelTurn?.({ calls, turn: turns, context })) ?? {};

    const remaining = cfg.maxToolCalls - toolCalls;
    const results = await mapLimit(calls, cfg.toolConcurrency, async (call, index) => {
      if (runSignal.aborted) return { call, output: { error: 'Run stopped.' } };
      if (index >= remaining) {
        return { call, output: { error: 'Tool call limit reached. Do not call any more tools; write your final summary.' } };
      }

      const gate = (await hooks.beforeToolCall?.(call, context)) ?? { allow: true };
      if (!gate.allow) return { call, output: gate.output };

      toolCalls += 1;
      let parsed;
      try {
        parsed = parseToolResult(await registry.callTool(call.name, call.args, { signal: runSignal }));
      } catch (err) {
        if (runSignal.aborted) return { call, output: { error: 'Run stopped.' } };
        parsed = { isError: true, data: { error: `Tool "${call.name}" failed: ${err.message}`, retryable: true } };
      }

      try {
        const output = hooks.afterToolCall ? await hooks.afterToolCall(call, parsed, context, runSignal) : parsed.data;
        return { call, output };
      } catch (err) {
        if (runSignal.aborted) return { call, output: { error: 'Run stopped.' } };
        throw err;
      }
    });

    if (runSignal.aborted) return stopped();
    contents.push(toFunctionResponseContent(results));

    if (turnDecision.stop) return limitReached(turnDecision.stop);
    if (toolCalls >= cfg.maxToolCalls) return limitReached(`Reached the limit of ${cfg.maxToolCalls} tool calls`);
  }
}
