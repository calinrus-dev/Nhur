import { birthDateProblem, validateCredentials } from './validation';

it('rejects malformed addresses before making a request', () => {
  expect(validateCredentials('not-an-address', 'password', 'login')).toBeTruthy();
  expect(validateCredentials(' hello@example.com ', 'password', 'login')).toBeNull();
});
it('requires stronger new passwords without rejecting existing short passwords at login', () => {
  expect(validateCredentials('hello@example.com', 'short', 'register')).toBeTruthy();
  expect(validateCredentials('hello@example.com', 'short', 'login')).toBeNull();
  expect(validateCredentials('hello@example.com', '', 'login')).toBeTruthy();
});
it('asks for the birth date without saying which age is needed', () => {
  const now = Date.parse('2026-12-24T10:00:00Z');
  expect(birthDateProblem('2012-12-24', false, now)).toBeNull();
  expect(birthDateProblem(null, false, now)?.closes).toBeUndefined();
  const young = birthDateProblem('2012-12-25', false, now);
  expect(young?.closes).toBe(true);
  expect(young?.message).not.toMatch(/\d/);
  // Another date right after gets the same answer.
  expect(birthDateProblem('1990-01-01', true, now)?.message).toBe(young?.message);
});
