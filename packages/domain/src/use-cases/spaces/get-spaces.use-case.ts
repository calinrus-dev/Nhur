import type { Result } from '@nhur/core/result/result';
import type { Failure } from '@nhur/core/errors/failure';
import type { Space } from '../../entities/space';
import type { SpaceRepository } from '../../repositories/space.repository';

/** Use case: list Spaces visible to the current user. */
export class GetSpacesUseCase {
  constructor(private readonly spaces: SpaceRepository) {}

  execute(): Promise<Result<Space[], Failure>> {
    return this.spaces.getSpaces();
  }
}
