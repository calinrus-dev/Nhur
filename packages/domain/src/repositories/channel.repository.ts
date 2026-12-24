import type { Result } from '@nhur/core/result/result';
import type { Failure } from '@nhur/core/errors/failure';
import type { Channel } from '../entities/channel';

/** Contract for Channel persistence. Implementations live in data/. */
export interface ChannelRepository {
  getChannelsBySpace(spaceId: string): Promise<Result<Channel[], Failure>>;
  getChannelById(id: string): Promise<Result<Channel, Failure>>;
}
