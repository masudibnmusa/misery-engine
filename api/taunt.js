// Optional Vercel serverless function: LLM-generated taunts (PROJECT.md §18.2).
// The API key is read only here, server-side. The client sends only { tacticId, profile }.

const TACTIC_NAMES = {
  'drifting-button': 'Drifting Button',
  'label-swap': 'Label Swap',
  'confirmation-spiral': 'Confirmation Spiral',
  'liar-loader': 'Liar Loader',
  'vague-error': 'Vague Error',
  'shrinking-text': 'Shrinking Text',
  'amnesia-form': 'Amnesia Form',
  'fake-disabled': 'Fake Disabled',
};
const PROFILES = new Set(['speedrunner', 'sniper', 'overthinker', 'wanderer', 'average']);
const MAX_LINE = 100;

/** @param {string} tacticName @param {string} profile */
const prompt = (tacticName, profile) =>
  `You are the sarcastic but harmless voice of a deliberately annoying booking app. Write ONE playful taunt (max 12 words) for a user who just experienced '${tacticName}'. Their behaviour profile is '${profile}'. No insults about identity, appearance, or intelligence. Output only the line.`;

async function callAnthropic(text, env) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.LLM_API_KEY,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify({
      model: env.LLM_MODEL || 'claude-opus-5-5',
      max_tokens: 2000,
      output_config: { effort: 'low' }, // one short line; no deep reasoning needed
      fallbacks: 'default',
      messages: [{ role: 'user', content: text }],
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (data.stop_reason === 'refusal') return null;
  return (data.content ?? [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
}

async function callOpenAICompatible(text, env) {
  const base = (env.LLM_BASE_URL || '').replace(/\/+$/, '');
  if (!base || !env.LLM_MODEL) return null;
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.LLM_API_KEY}` },
    body: JSON.stringify({ model: env.LLM_MODEL, max_tokens: 60, messages: [{ role: 'user', content: text }] }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return String(data.choices?.[0]?.message?.content ?? '').trim();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const env = process.env;
  if (!env.LLM_API_KEY) return res.status(503).json({ error: 'LLM not configured' });

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON' });
    }
  }
  // Whitelist both fields: nothing user-controlled reaches the prompt.
  const tacticName = TACTIC_NAMES[body?.tacticId];
  const profile = body?.profile;
  if (!tacticName || !PROFILES.has(profile)) return res.status(400).json({ error: 'Unknown tacticId or profile' });

  try {
    const text = prompt(tacticName, profile);
    const raw = env.LLM_PROVIDER === 'openai-compatible' ? await callOpenAICompatible(text, env) : await callAnthropic(text, env);
    const line = (raw || '').split('\n')[0].replace(/^["'\s]+|["'\s]+$/g, '');
    if (!line || line.length > MAX_LINE) return res.status(502).json({ error: 'No usable line' });
    return res.status(200).json({ line });
  } catch {
    return res.status(502).json({ error: 'Upstream failed' });
  }
}
