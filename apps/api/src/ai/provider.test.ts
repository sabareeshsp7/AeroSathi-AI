import { afterEach, expect, it, vi } from 'vitest';
import { aiOptions, configuredProviders } from './provider.js';

const origin = 'https://test-resource.services.ai.azure.com';
const config = {
  AZURE_OPENAI_DEPLOYMENT: 'gpt-5-mini',
  AZURE_OPENAI_API_KEY: 'test-only-key',
};
const input = {
  system: 'Use verified evidence.',
  context: '{"question":"What does the AQI mean?"}',
  maxTokens: 768,
  answerRequired: true,
  signal: new AbortController().signal,
};
const answer = '{"answer":"The reading is estimated.","picks":[]}';

afterEach(() => vi.unstubAllGlobals());

it.each(['/openai/v1/responses', '/openai/v1/responses/'])(
  'uses structured Responses output for %s',
  async (path) => {
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(origin + '/openai/v1/responses');
      expect(init.method).toBe('POST');
      expect(JSON.parse(String(init.body))).toMatchObject({
        model: 'gpt-5-mini',
        instructions: input.system,
        input: input.context,
        store: false,
        max_output_tokens: input.maxTokens,
        text: { format: { strict: true, schema: { required: ['picks', 'answer'] } } },
      });
      return Response.json({
        object: 'response',
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text: answer }] }],
        usage: { input_tokens: 40, output_tokens: 20 },
      });
    });
    vi.stubGlobal('fetch', fetch);
    const [provider] = configuredProviders({ ...config, AZURE_OPENAI_ENDPOINT: origin + path });
    await expect(provider?.generate(input)).resolves.toEqual({
      text: answer,
      usage: { input: 40, output: 20 },
    });
    expect(fetch).toHaveBeenCalledOnce();
  },
);

it('uses Chat Completions for a base URL and rejects refusals', async () => {
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toBe(origin + '/openai/v1/chat/completions');
    expect(JSON.parse(String(init.body))).toMatchObject({
      messages: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.context },
      ],
    });
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: null, refusal: 'Refused' } }],
    });
  });
  vi.stubGlobal('fetch', fetch);
  const [provider] = configuredProviders({ ...config, AZURE_OPENAI_ENDPOINT: origin });
  await expect(provider?.generate(input)).rejects.toThrow('incomplete_output');
  expect(fetch).toHaveBeenCalledOnce();
});

it('rejects incomplete Responses output', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ status: 'incomplete', output: [] })),
  );
  const [provider] = configuredProviders({
    ...config,
    AZURE_OPENAI_ENDPOINT: origin + '/openai/v1/responses',
  });
  await expect(provider?.generate(input)).rejects.toThrow('incomplete_output');
});

it.each([
  undefined,
  'not a URL',
  'http://test-resource.services.ai.azure.com',
  'https://test-resource.services.ai.azure.com.example.org',
  'https://user@test-resource.services.ai.azure.com',
  origin + ':8443',
  origin + '/different-path',
  origin + '/openai/v1/responses?extra=1',
  origin + '/openai/v1/responses#extra',
])('rejects an invalid Azure endpoint (%s)', (endpoint) => {
  expect(configuredProviders({ ...config, AZURE_OPENAI_ENDPOINT: endpoint })).toEqual([]);
});

it('requires a key and deployment and skips Gemini on Azure-only routes', () => {
  const env = {
    ...config,
    AZURE_OPENAI_ENDPOINT: origin,
    GEMINI_API_KEY: 'test-only-fallback',
    GEMINI_MODEL: 'test-model',
    GEMINI_FALLBACK_ENABLED: 'true',
    GEMINI_ADULT_DEPLOYMENT_CONFIRMED: 'true',
  };
  expect(configuredProviders(env, 'azure-only').map(({ id }) => id)).toEqual(['azure-openai']);
  expect(configuredProviders({ ...env, AZURE_OPENAI_API_KEY: '' }, 'azure-only')).toEqual([]);
  expect(configuredProviders({ ...env, AZURE_OPENAI_DEPLOYMENT: '' }, 'azure-only')).toEqual([]);
});

it('enforces numeric configuration bounds and preserves an explicit zero hourly limit', () => {
  expect(
    aiOptions({
      AI_TIMEOUT_MS: '999',
      AI_MAX_OUTPUT_TOKENS: '2049',
      AI_HOURLY_PROVIDER_LIMIT: '0',
    }),
  ).toEqual({ timeoutMs: 9000, maxTokens: 768, hourlyLimit: 0 });
  expect(
    aiOptions({
      AI_TIMEOUT_MS: '20000',
      AI_MAX_OUTPUT_TOKENS: '128',
      AI_HOURLY_PROVIDER_LIMIT: '1.5',
    }),
  ).toEqual({ timeoutMs: 20000, maxTokens: 128, hourlyLimit: 60 });
});
