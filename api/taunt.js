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

async function callGemini(text, env) {
  const model = env.LLM_MODEL || 'gemini-3.5-flash-lite';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': env.LLM_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { maxOutputTokens: 2000 }, // leaves room for thinking tokens
    }),
  });
  if (!res.ok) return null;
  const candidate = (await res.json()).candidates?.[0];
  if (candidate?.finishReason !== 'STOP') return null; // blocked or cut off
  return (candidate.content?.parts ?? [])
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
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

const PROVIDERS = { gemini: callGemini, 'openai-compatible': callOpenAICompatible };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const env = process.env;
  // Reject unknown providers so another provider's key is never sent to Google.
  const callLLM = PROVIDERS[env.LLM_PROVIDER || 'gemini'];
  if (!env.LLM_API_KEY || !callLLM) return res.status(503).json({ error: 'LLM not configured' });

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
    const raw = await callLLM(text, env);
    const line = (raw || '').split('\n')[0].replace(/^["'\s]+|["'\s]+$/g, '');
    if (!line || line.length > MAX_LINE) return res.status(502).json({ error: 'No usable line' });
    return res.status(200).json({ line });
  } catch {
    return res.status(502).json({ error: 'Upstream failed' });
  }
}
