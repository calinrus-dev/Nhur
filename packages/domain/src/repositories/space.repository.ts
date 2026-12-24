import type { Result } from '@nhur/core/result/result';
import type { Failure } from '@nhur/core/errors/failure';
import type { Space } from '../entities/space';

/** Parameters accepted when creating a Space. */
export interface CreateSpaceParams {
  name: string;
  description: string;
  visibility: Space['visibility'];
  iconUrl?: string;
}

/** Contract for Space persistence. Implementations live in data/. */
export interface SpaceRepository {
  getSpaces(): Promise<Result<Space[], Failure>>;
  getSpaceById(id: string): Promise<Result<Space, Failure>>;
  createSpace(params: CreateSpaceParams): Promise<Result<Space, Failure>>;
}
