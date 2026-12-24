import { loadLocalMedia } from './local-media';
import { entryMediaPlace, publishPictures } from './publish-pictures';
import { uploadRemoteMedia } from './remote-media';

jest.mock('./local-media', () => ({ loadLocalMedia: jest.fn(), releaseLocalMedia: jest.fn() }));
jest.mock('./picture-mime', () => ({ pictureMime: async () => 'image/png' }));
jest.mock('./remote-media', () => ({ MediaError: Error, uploadRemoteMedia: jest.fn() }));
const load = loadLocalMedia as jest.Mock, upload = uploadRemoteMedia as jest.Mock;
const id = '11111111-1111-4111-8111-111111111111';
beforeEach(() => {
  load.mockReset().mockResolvedValue('file:///a');
  upload.mockReset().mockImplementation(async (file: { id: string }) => `media:${file.id}`);
});

it('uploads each picture once and leaves the rest of the document alone', async () => {
  const page = { cover: `local:${id}`, blocks: [{ type: 'container', children: [{ props: { url: `local:${id}` } }, { props: { content: 'local: aquí', url: 'asset:world' } }] }] };
  const place = { spaceId: 's' }, onProgress = jest.fn();
  expect(await publishPictures(page, { ownerId: 'me', place, onProgress })).toEqual(JSON.parse(JSON.stringify(page).replaceAll('local:1', 'media:1')));
  expect(upload.mock.calls).toEqual([[{ ownerId: 'me', uri: 'file:///a', id, mime: 'image/png', place }]]);
  expect(onProgress.mock.calls).toEqual([[0, 1]]);
});
it('does not publish when a picture is gone', async () => {
  load.mockResolvedValue(null);
  await expect(publishPictures([`local:${id}`], { ownerId: 'me', place: {} })).rejects.toThrow('Falta una imagen');
});
it('keeps the pictures inside the place of the Entry', () => {
  expect(entryMediaPlace({ audience: 'channel', spaceId: 's', channelId: 'c' })).toEqual({ channelId: 'c' });
  expect(entryMediaPlace({ audience: undefined, spaceId: 's', channelId: 'c' })).toEqual({ spaceId: 's' });
  expect(entryMediaPlace({ audience: 'global', spaceId: null, channelId: null })).toEqual({});
});
