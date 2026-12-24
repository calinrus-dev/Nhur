import type { Result } from '@nhur/core/result/result';
import { err } from '@nhur/core/result/result';
import { ValidationFailure, type Failure } from '@nhur/core/errors/failure';
import type { Space } from '../../entities/space';
import type { CreateSpaceParams, SpaceRepository } from '../../repositories/space.repository';

/** Use case: create a new Space after validating input. */
export class CreateSpaceUseCase {
  constructor(private readonly spaces: SpaceRepository) {}

  async execute(params: CreateSpaceParams): Promise<Result<Space, Failure>> {
    const name = params.name.trim();
    if (name.length === 0) {
      return err(new ValidationFailure('Space name must not be empty.'));
    }
    return this.spaces.createSpace({ ...params, name });
  }
}
