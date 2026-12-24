import { MINIMUM_AGE, yearsSince } from '@nhur/domain';

export type AuthMode = 'login' | 'register';
export function validateCredentials(email: string, password: string, mode: AuthMode) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Escribe un correo electrónico válido.';
  if (!password) return 'Escribe tu contraseña.';
  if (mode === 'register' && password.length < 8) return 'Usa al menos 8 caracteres para tu contraseña.';
  return null;
}
/** `closes` stops other tries for a while. The message never tells the age that is needed. */
export function birthDateProblem(birthDate: string | null, closed: boolean, now = Date.now()): { message: string; closes?: true } | null {
  if (closed) return { message: 'Ahora mismo no podemos crear tu cuenta.' };
  if (!birthDate) return { message: 'Escribe tu fecha de nacimiento.' };
  return yearsSince(birthDate, now) < MINIMUM_AGE ? { message: 'Ahora mismo no podemos crear tu cuenta.', closes: true } : null;
}
