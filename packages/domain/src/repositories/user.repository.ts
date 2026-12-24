import type { Result } from '@nhur/core/result/result';
import type { Failure } from '@nhur/core/errors/failure';
import type { User } from '../entities/user';

/** Contract for User persistence. Implementations live in data/. */
export interface UserRepository {
  getUserById(id: string): Promise<Result<User, Failure>>;
  getCurrentUser(): Promise<Result<User, Failure>>;
}
