import { err, ValidationFailure } from "@nhur/core";
import type { SocialState } from "../social/model";
import type { GovernanceMutation } from "./types";

export type Op<K extends GovernanceMutation["type"]> = Extract<GovernanceMutation, { type: K }>;
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const no = (message: string) => err(new ValidationFailure(message));
export const spaceOf = (state: SocialState, spaceId: string) => state.spaces.find((space) => space.id === spaceId);
export const fits = (value: string, minimum: number, maximum: number) => value.trim().length >= minimum && value.length <= maximum;
export const later = (at: string, time: number) => new Date(Date.parse(at) + time).toISOString();
/** Replaces the row with the same id where it was, or adds it at the end. */
export const put = <T extends { id: string }>(rows: T[] | undefined, row: T): T[] =>
  rows?.some((item) => item.id === row.id) ? rows.map((item) => (item.id === row.id ? row : item)) : [...(rows ?? []), row];
