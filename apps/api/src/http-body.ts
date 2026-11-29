export async function readBoundedText(stream: ReadableStream<Uint8Array> | null, maxBytes: number) {
  if (!stream) throw new Error('missing_body');
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new RangeError('payload_too_large');
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function readUpstreamText(response: Response, maxBytes: number) {
  if (Number(response.headers.get('content-length')) > maxBytes) {
    void response.body?.cancel().catch(() => undefined);
    throw new RangeError('payload_too_large');
  }
  return readBoundedText(response.body, maxBytes);
}
