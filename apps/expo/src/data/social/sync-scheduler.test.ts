import { SocialSyncScheduler } from './sync-scheduler';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('loads immediately and uses five refreshes in ten idle minutes instead of twenty', async () => {
  const perform = jest.fn(async () => {});
  const scheduler = new SocialSyncScheduler(perform, () => null);
  scheduler.setAvailable(true);
  expect(perform).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(10 * 60_000);
  expect(perform).toHaveBeenCalledTimes(6);

  scheduler.setChatActive(true);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(perform).toHaveBeenCalledTimes(8);
  scheduler.setChatActive(false);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(perform).toHaveBeenCalledTimes(8);
});

it('does no periodic or requested work while unavailable and resumes only once', async () => {
  const perform = jest.fn(async () => {});
  const scheduler = new SocialSyncScheduler(perform, () => null);
  scheduler.setAvailable(true);
  await jest.advanceTimersByTimeAsync(5_000);
  scheduler.setAvailable(false);
  await scheduler.request();
  await jest.advanceTimersByTimeAsync(10 * 60_000);
  expect(perform).toHaveBeenCalledTimes(1);

  scheduler.setAvailable(true);
  scheduler.setAvailable(true);
  expect(perform).toHaveBeenCalledTimes(2);
});

it('coalesces callers into one trailing sync and never polls during in-flight work', async () => {
  let finish!: () => void;
  const perform = jest.fn(async () => {}).mockImplementationOnce(
    () => new Promise<void>((resolve) => { finish = resolve; }),
  );
  const scheduler = new SocialSyncScheduler(perform, () => null);
  scheduler.setAvailable(true);
  const first = scheduler.request(), second = scheduler.request();
  expect(first).toBe(second);
  await jest.advanceTimersByTimeAsync(3 * 60_000);
  expect(perform).toHaveBeenCalledTimes(1);

  finish();
  await first;
  expect(perform).toHaveBeenCalledTimes(2);
});

it('wakes the pending outbox at its stored deadline even outside chat', async () => {
  let retryAt: number | null = Date.now() + 2_000;
  const perform = jest.fn(async () => {});
  const scheduler = new SocialSyncScheduler(perform, () => retryAt);
  scheduler.setAvailable(true);
  await jest.advanceTimersByTimeAsync(1_999);
  expect(perform).toHaveBeenCalledTimes(1);
  retryAt = null;
  await jest.advanceTimersByTimeAsync(1);
  expect(perform).toHaveBeenCalledTimes(2);
});

it('sends to a live chat without the whole copy, whose turn is not delayed nor lost', async () => {
  const perform = jest.fn(async (_pull: boolean) => {});
  const scheduler = new SocialSyncScheduler(perform, () => null, () => true);
  scheduler.setAvailable(true);
  scheduler.setChatActive(true);
  await jest.advanceTimersByTimeAsync(90_000);
  await scheduler.request(false);
  expect(perform.mock.calls).toEqual([[true], [false]]);
  await jest.advanceTimersByTimeAsync(30_000);
  expect(perform.mock.calls).toEqual([[true], [false], [true]]);

  // Someone asks for the copy while a message is on its way.
  void scheduler.request(false);
  void scheduler.request(false);
  await scheduler.request();
  expect(perform.mock.calls.slice(3)).toEqual([[false], [true]]);
});
