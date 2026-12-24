import { err, isErr, isOk, ok } from './result';

describe('Result', () => {
  it('ok() wraps a success value', () => {
    const result = ok(42);
    expect(isOk(result)).toBe(true);
    if (isOk(result)) expect(result.value).toBe(42);
  });

  it('err() wraps a failure', () => {
    const result = err(new Error('boom'));
    expect(isErr(result)).toBe(true);
    if (isErr(result)) expect(result.error.message).toBe('boom');
  });
});
