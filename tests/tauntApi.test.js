import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import handler from '../api/taunt.js';

const reply = (candidate) => ({ ok: true, json: async () => ({ candidates: [candidate] }) });

async function post() {
  const res = {
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return handler({ method: 'POST', body: { tacticId: 'drifting-button', profile: 'sniper' } }, res);
}

let fetchMock;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('LLM_API_KEY', 'test-key');
  vi.stubEnv('LLM_PROVIDER', '');
  vi.stubEnv('LLM_MODEL', '');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('taunt API (Gemini)', () => {
  it('calls Gemini by default, keeps the key out of the URL and skips thought parts', async () => {
    fetchMock.mockResolvedValue(
      reply({ finishReason: 'STOP', content: { parts: [{ text: 'thinking', thought: true }, { text: '"Missed ' }, { text: 'again!"' }] } }),
    );
    const res = await post();
    expect(res.code).toBe(200);
    expect(res.body).toEqual({ line: 'Missed again!' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('test-key');
    expect(JSON.parse(init.body).contents[0].parts[0].text).toContain('Drifting Button');
  });

  it.each([
    ['blocked prompt', { ok: true, json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }) }],
    ['cut-off reply', reply({ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Missed' }] } })],
    ['HTTP error', { ok: false }],
  ])('returns 502 for a %s', async (_name, response) => {
    fetchMock.mockResolvedValue(response);
    expect((await post()).code).toBe(502);
  });

  it('never sends the key when the provider is unknown', async () => {
    vi.stubEnv('LLM_PROVIDER', 'anthropic');
    expect((await post()).code).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
