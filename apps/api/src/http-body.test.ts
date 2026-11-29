import { expect, it, vi } from 'vitest';
import { readBoundedText, readUpstreamText } from './http-body.js';

it('counts bytes across chunks and cancels oversized request streams', async () => {
  const cancel = vi.fn();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('अ'));
      controller.enqueue(new TextEncoder().encode('आ'));
    },
    cancel,
  });
  await expect(readBoundedText(stream, 5)).rejects.toBeInstanceOf(RangeError);
  expect(cancel).toHaveBeenCalledOnce();
});

it('rejects inflated content length and decodes valid UTF-8', async () => {
  await expect(
    readUpstreamText(new Response('short', { headers: { 'content-length': '100' } }), 5),
  ).rejects.toBeInstanceOf(RangeError);
  await expect(readUpstreamText(new Response('தமிழ்'), 30)).resolves.toBe('தமிழ்');
});
