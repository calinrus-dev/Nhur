import type { Failure, Result } from "@nhur/core";
import { channelHandlers } from "../channels";
import { chatHandlers } from "../chat";
import { contentHandlers } from "../content";
import { identityHandlers } from "../identity";
import { governanceHandlers } from "../governance";
import { packHandlers } from "../packs";
import { portabilityHandlers } from "../portability";
import { safetyHandlers } from "../safety";
import { spaceHandlers } from "../spaces";
import type { FeatureHandlers, FeatureMutation } from "./features";
import type { SocialState } from "./model";

// Built on first use: the feature folders and the model import each other.
let table: FeatureHandlers<FeatureMutation> | undefined;
const handlers = () =>
  (table ??= { ...chatHandlers, ...spaceHandlers, ...channelHandlers, ...identityHandlers, ...contentHandlers, ...safetyHandlers, ...governanceHandlers, ...packHandlers, ...portabilityHandlers });

export const isFeatureType = (type: unknown): type is FeatureMutation["type"] =>
  typeof type === "string" && Object.hasOwn(handlers(), type);

export function applyFeature(state: SocialState, mutation: FeatureMutation): Result<SocialState, Failure> {
  const handler = handlers()[mutation.type] as (
    state: SocialState,
    mutation: FeatureMutation,
  ) => Result<SocialState, Failure>;
  return handler(state, mutation);
}
