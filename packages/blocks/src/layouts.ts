import type { Block } from "@nhur/domain/entities/block";
import { isContentRating } from "@nhur/domain/safety/rating";
import type { ContentRating } from "@nhur/domain/safety/types";
import { isPictureRef, type PictureRef } from "@nhur/domain/social/theme-spec";
import { PAGE_EFFECT, validExtras, validPage, validWidget } from "./widgets";

/**
 * Rich pieces built over the types that every client already knows, so an older reader still shows their content.
 * A gallery is a container with `images`, a spoiler is a container that starts folded,
 * and a quiz question is a `poll` with `answers`.
 */
export const GALLERY_LAYOUT = "gallery";
export const SPOILER_LAYOUT = "spoiler";
/** `effect` block with the settings of the page. It draws nothing. */
export const COVER_EFFECT = "cover";
export const GALLERY_LIMIT = 30;
export const CAPTION_LIMIT = 240;

export interface GalleryImage { source: PictureRef; caption?: string; /** Covers only this picture. */ rating?: ContentRating }

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const optionalText = (value: unknown, max: number) => value === undefined || (typeof value === "string" && value.length <= max);

export const isGallery = (block: Pick<Block, "type" | "props">) => block.type === "container" && block.props.layout === GALLERY_LAYOUT;
export const isSpoiler = (block: Pick<Block, "type" | "props">) => block.type === "container" && block.props.layout === SPOILER_LAYOUT;
/** With `answers`, even empty while it is being written, the poll is a quiz question. */
export const isQuiz = (block: Pick<Block, "type" | "props">) => block.type === "poll" && Array.isArray(block.props.answers);

export const isGalleryImage = (value: unknown): value is GalleryImage =>
  record(value) && isPictureRef(value.source) && optionalText(value.caption, CAPTION_LIMIT) &&
  (value.rating === undefined || isContentRating(value.rating));
export const galleryViews = ["mosaic", "carousel", "compare"] as const;
export type GalleryView = (typeof galleryViews)[number];
/** Two pictures can be compared by sliding one over the other. */
export const galleryView = (block: Pick<Block, "props">): GalleryView => galleryViews.find((view) => view === block.props.view) ?? "mosaic";
export const galleryImages = (block: Pick<Block, "type" | "props">): GalleryImage[] =>
  isGallery(block) && Array.isArray(block.props.images) ? block.props.images.filter(isGalleryImage) : [];

/** Part of the cover that stays in view: 0 is its top, 1 its bottom. */
export function coverFocus(blocks: readonly Pick<Block, "type" | "props">[]): number {
  const focus = blocks.find((block) => block.type === "effect" && block.props.effect === COVER_EFFECT)?.props.focus;
  return typeof focus === "number" ? focus : 0.5;
}

/** Checks of the pieces above. Any other block passes. */
export function validLayout({ type, props, children }: { type: unknown; props: Record<string, unknown>; children: unknown[] }, draft: boolean): boolean {
  if (type === "container" && props.layout === GALLERY_LAYOUT) {
    const { images } = props;
    return !children.length && Array.isArray(images) && images.length <= GALLERY_LIMIT && optionalText(props.view, 20) && (draft || images.length > 0) && images.every(isGalleryImage);
  }
  if (type === "container" && props.layout === SPOILER_LAYOUT) return optionalText(props.title, 120) && children.length > 0;
  if (type === "container") return validWidget(props, children, draft);
  if (type === "effect" && props.effect === PAGE_EFFECT) return validPage(props);
  if (type === "effect" && props.effect === COVER_EFFECT) return typeof props.focus === "number" && props.focus >= 0 && props.focus <= 1;
  if (type === "poll") {
    const { answers, options, explanation, multiple } = props;
    const count = Array.isArray(options) ? options.length : 0;
    return (
      (multiple === undefined || typeof multiple === "boolean") &&
      optionalText(explanation, 500) &&
      (answers === undefined ||
        (Array.isArray(answers) && answers.length <= count && answers.every((answer) => Number.isInteger(answer) && answer >= 0 && answer < count)))
    );
  }
  return validExtras(type, props);
}
