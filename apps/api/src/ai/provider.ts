import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

export const selectionJson = {
  type: 'object',
  additionalProperties: false,
  required: ['picks'],
  properties: {
    picks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['actionId', 'citationIds', 'evidenceIds', 'windowId'],
        properties: {
          actionId: { type: 'string' },
          citationIds: { type: 'array', items: { type: 'string' } },
          evidenceIds: { type: 'array', items: { type: 'string' } },
          windowId: { type: ['string', 'null'] },
        },
      },
    },
  },
};

export type ProviderUsage = { input: number; output: number };
const answerJson = {
  ...selectionJson,
  required: [...selectionJson.required, 'answer'],
  properties: { ...selectionJson.properties, answer: { type: 'string' } },
};
export interface AiProvider {
  id: 'azure-openai' | 'gemini';
  generate(input: {
    system: string;
    context: string;
    maxTokens: number;
    answerRequired?: boolean;
    signal: AbortSignal;
  }): Promise<{ text: string; usage: ProviderUsage }>;
}

function parseAzureEndpoint(endpoint?: string) {
  if (!endpoint) return null;
  try {
    const url = new URL(endpoint);
    const path = url.pathname.replace(/\/$/, '') || '/';
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      url.search ||
      url.hash ||
      !/^[\w-]+\.(openai\.azure\.com|services\.ai\.azure\.com)$/.test(url.hostname) ||
      !['/', '/openai/v1', '/openai/v1/responses'].includes(path)
    )
      return null;
    return { baseURL: url.origin + '/openai/v1/', useResponses: path === '/openai/v1/responses' };
  } catch {
    return null;
  }
}

export function configuredProviders(
  env = process.env,
  mode: 'azure-only' | 'with-fallback' = 'with-fallback',
): AiProvider[] {
  const providers: AiProvider[] = [];
  const endpoint = parseAzureEndpoint(env.AZURE_OPENAI_ENDPOINT);
  const deployment = env.AZURE_OPENAI_DEPLOYMENT;
  if (endpoint && deployment && env.AZURE_OPENAI_API_KEY) {
    const { baseURL, useResponses } = endpoint;
    const client = new OpenAI({ baseURL, apiKey: env.AZURE_OPENAI_API_KEY, maxRetries: 0 });
    providers.push({
      id: 'azure-openai',
      async generate({ system, context, maxTokens, signal, answerRequired }) {
        if (useResponses) {
          const response = await client.responses.create(
            {
              model: deployment,
              instructions: system,
              input: context,
              store: false,
              reasoning: { effort: 'low' },
              max_output_tokens: maxTokens,
              text: {
                format: {
                  type: 'json_schema',
                  name: 'grounded_action_selection',
                  strict: true,
                  schema: answerRequired ? answerJson : selectionJson,
                },
              },
            },
            { signal },
          );
          if (response.status !== 'completed' || !response.output_text)
            throw new Error('incomplete_output');
          return {
            text: response.output_text,
            usage: {
              input: response.usage?.input_tokens ?? 0,
              output: response.usage?.output_tokens ?? 0,
            },
          };
        }
        const response = await client.chat.completions.create(
          {
            model: deployment,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: context },
            ],
            response_format: {
              type: 'json_schema',
              json_schema: {
                name: 'grounded_action_selection',
                strict: true,
                schema: answerRequired ? answerJson : selectionJson,
              },
            },
            max_completion_tokens: maxTokens,
          },
          { signal },
        );
        const first = response.choices[0];
        if (
          !first ||
          first.finish_reason !== 'stop' ||
          first.message.refusal ||
          !first.message.content
        )
          throw new Error('incomplete_output');
        return {
          text: first.message.content,
          usage: {
            input: response.usage?.prompt_tokens ?? 0,
            output: response.usage?.completion_tokens ?? 0,
          },
        };
      },
    });
  }
  if (mode === 'azure-only') return providers;
  const model = env.GEMINI_MODEL;
  if (
    env.GEMINI_FALLBACK_ENABLED === 'true' &&
    env.GEMINI_ADULT_DEPLOYMENT_CONFIRMED === 'true' &&
    env.GEMINI_API_KEY &&
    model
  ) {
    const client = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: { retryOptions: { attempts: 1 } },
    });
    providers.push({
      id: 'gemini',
      async generate({ system, context, maxTokens, signal }) {
        const response = await client.models.generateContent({
          model,
          contents: context,
          config: {
            systemInstruction: system,
            responseMimeType: 'application/json',
            responseJsonSchema: selectionJson,
            maxOutputTokens: maxTokens,
            abortSignal: signal,
          },
        });
        if (response.candidates?.[0]?.finishReason !== 'STOP' || !response.text)
          throw new Error('incomplete_output');
        return {
          text: response.text,
          usage: {
            input: response.usageMetadata?.promptTokenCount ?? 0,
            output:
              (response.usageMetadata?.candidatesTokenCount ?? 0) +
              (response.usageMetadata?.thoughtsTokenCount ?? 0),
          },
        };
      },
    });
  }
  return providers;
}

export function aiOptions(env = process.env) {
  function read(input: string | undefined, min: number, max: number, fallback: number) {
    if (input === undefined || !/^\d+$/.test(input)) return fallback;
    const parsed = z.coerce.number().int().min(min).max(max).safeParse(input);
    return parsed.success ? parsed.data : fallback;
  }
  return {
    timeoutMs: read(env.AI_TIMEOUT_MS, 1000, 20_000, 9000),
    maxTokens: read(env.AI_MAX_OUTPUT_TOKENS, 128, 2048, 768),
    hourlyLimit: read(env.AI_HOURLY_PROVIDER_LIMIT, 0, 100_000, 60),
  };
}
