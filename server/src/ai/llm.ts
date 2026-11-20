/**
 * LLM integration layer. Supports Anthropic (Claude), OpenAI and any OpenAI-compatible
 * endpoint such as a local Ollama server. Uses native fetch — no SDK required.
 *
 * When LLM_PROVIDER is empty, `llmAvailable()` is false and every AI feature falls back
 * to the rule-based engine, which is labelled "Rule-based engine (no LLM)" in the UI.
 * We never claim an LLM ran when it did not.
 */
import { config } from '../config.js';

export interface LlmInfo {
  available: boolean;
  provider: string | null;
  model: string | null;
}

export function llmInfo(): LlmInfo {
  const c = config.llm;
  if (c.provider === 'anthropic' && c.anthropicKey) return { available: true, provider: 'anthropic', model: c.anthropicModel };
  if (c.provider === 'openai' && c.openaiKey) return { available: true, provider: 'openai', model: c.openaiModel };
  if (c.provider === 'ollama') return { available: true, provider: 'ollama', model: c.ollamaModel };
  return { available: false, provider: null, model: null };
}

export const llmAvailable = () => llmInfo().available;

export async function complete(system: string, user: string, opts: { maxTokens?: number; json?: boolean } = {}): Promise<string> {
  const info = llmInfo();
  if (!info.available) throw new Error('No LLM provider configured');
  const c = config.llm;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    if (info.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': c.anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: c.anthropicModel,
          max_tokens: opts.maxTokens ?? 4000,
          system,
          messages: [{ role: 'user', content: user }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data: any = await res.json();
      return (data.content || []).map((b: any) => b.text || '').join('');
    }
    const base = info.provider === 'ollama' ? (c.openaiBaseUrl.includes('openai.com') ? 'http://localhost:11434/v1' : c.openaiBaseUrl) : c.openaiBaseUrl;
    const res = await fetch(`${base.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        ...(c.openaiKey ? { authorization: `Bearer ${c.openaiKey}` } : {}),
      },
      body: JSON.stringify({
        model: info.model,
        max_tokens: opts.maxTokens ?? 4000,
        temperature: 0.1,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`LLM API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data: any = await res.json();
    return data.choices?.[0]?.message?.content || '';
  } finally {
    clearTimeout(timer);
  }
}

/** Extract the first JSON object from a model response. */
export function parseJsonLoose<T = unknown>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object in LLM response');
  return JSON.parse(body.slice(start, end + 1)) as T;
}
