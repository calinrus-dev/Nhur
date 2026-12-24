import { err, ok, ServerFailure, ValidationFailure } from '@nhur/core';
import { SpaceVisibility, type Space } from '../../entities/space';
import type { SpaceRepository } from '../../repositories/space.repository';
import { CreateSpaceUseCase } from './create-space.use-case';

describe('CreateSpaceUseCase', () => {
  const repository: jest.Mocked<SpaceRepository> = {
    getSpaces: jest.fn(),
    getSpaceById: jest.fn(),
    createSpace: jest.fn(),
  };
  const params = { name: '  Ilustración  ', description: 'Crear juntos', visibility: SpaceVisibility.Public };
  beforeEach(() => jest.clearAllMocks());

  it('rejects an empty name before persistence', async () => {
    const result = await new CreateSpaceUseCase(repository).execute({ ...params, name: '  ' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeInstanceOf(ValidationFailure);
    expect(repository.createSpace).not.toHaveBeenCalled();
  });

  it('normalizes the name and preserves repository failures', async () => {
    const failure = new ServerFailure('Unavailable');
    repository.createSpace.mockResolvedValue(err(failure));
    const result = await new CreateSpaceUseCase(repository).execute(params);
    expect(repository.createSpace).toHaveBeenCalledWith({ ...params, name: 'Ilustración' });
    expect(result).toEqual(err(failure));
  });

  it('returns the stored entity unchanged', async () => {
    const space: Space = {
      ...params, id: 'space-1', ownerId: 'owner-1', memberCount: 1,
      createdAt: '2026-09-19T00:00:00Z', updatedAt: '2026-09-19T00:00:00Z',
    };
    repository.createSpace.mockResolvedValue(ok(space));
    expect(await new CreateSpaceUseCase(repository).execute(params)).toEqual(ok(space));
  });
});
