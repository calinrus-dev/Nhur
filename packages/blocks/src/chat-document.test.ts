import { decodeChat, encodeChat, plainChat } from './chat-document';
import { messageImageCount, messagePreview } from '@nhur/domain';
it('round-trips formatted messages and reusable blocks without leaking the wire format into previews', () => {
  const doc = { ...plainChat('Hola'), bold: true, size: 18 as const, blocks: [{ id: 'table', type: 'table' as const, props: { rows: [['A','B']] }, children: [] }] };
  const body = encodeChat(doc);
  expect(decodeChat(body)).toEqual(doc);
  expect(messagePreview(body)).toBe('Hola');
  expect(encodeChat(plainChat('Normal'))).toBe('Normal');
});
it('rejects oversized, active-content and donation payloads in chat', () => {
  expect(() => encodeChat({ ...plainChat('a'.repeat(2000)), bold: true })).toThrow();
  expect(() => encodeChat({ ...plainChat(), blocks: [{ id: 'x', type: 'image', props: { url: 'javascript:alert(1)' }, children: [] }] })).toThrow();
  expect(() => encodeChat({ ...plainChat(), blocks: [{ id: 'x', type: 'donation', props: { title: 'Apoyo', goal: 100 }, children: [] }] })).toThrow();
  const body = encodeChat({ ...plainChat(), blocks: [{ id: 'image', type: 'image', props: { url: 'https://example.com/i.png' }, children: [] }] });
  expect(messageImageCount(body)).toBe(1);
});
