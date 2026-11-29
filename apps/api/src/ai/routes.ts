import {
  AiRequest,
  airQuestionFocus,
  classifyAirQuestion,
  type AiMode,
} from '../../../../packages/contracts/src/ai.js';
import type { Context } from './context.js';
import type { createAiEngine } from './engine.js';
import { readBoundedText } from '../http-body.js';

const maxBytes = 48_000;
export async function readAiBody(stream: ReadableStream<Uint8Array> | null) {
  return readBoundedText(stream, maxBytes);
}

export function aiHandler(
  engine: Pick<ReturnType<typeof createAiEngine>, 'answer'>,
  contextFor: (city?: string, focus?: AiRequest['focus']) => Promise<Context>,
  allowCloud: boolean,
) {
  return async (mode: AiMode, body: string) => {
    if (Buffer.byteLength(body, 'utf8') > maxBytes)
      return { status: 413, jsonBody: { code: 'payload_too_large' } };
    let data: unknown;
    try {
      data = JSON.parse(body) as unknown;
    } catch {
      return { status: 400, jsonBody: { code: 'invalid_json' } };
    }
    const request = AiRequest.safeParse(data);
    if (!request.success) return { status: 400, jsonBody: { code: 'invalid_request' } };
    if (!allowCloud && (request.data.cloud || request.data.personalization)) {
      return { status: 403, jsonBody: { code: 'cloud_not_allowed' } };
    }
    const topic = request.data.question
      ? classifyAirQuestion(request.data.question)
      : request.data.topic;
    const focus =
      request.data.focus ??
      (request.data.question ? airQuestionFocus(request.data.question) : undefined);
    const context = await contextFor(
      topic === 'unsupported' && !allowCloud ? undefined : request.data.city,
      focus,
    );
    return {
      status: 200,
      jsonBody: await engine.answer(
        mode,
        { ...request.data, ...(focus ? { focus } : {}) },
        context,
      ),
    };
  };
}
