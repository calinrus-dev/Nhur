/**
 * Smart Block — the building unit of Entries.
 * Blocks form a tree: `container` blocks hold children.
 */

export type BlockType =
  | "text"
  | "container"
  | "separator"
  | "image"
  | "button"
  | "divider"
  | "effect"
  | "poll"
  | "quote"
  | "checklist"
  | "list"
  | "table"
  | "video"
  | "callout"
  | "code"
  | "donation"
  | "locked"
  | "file"
  | "link";

export interface Block {
  id: string;
  type: BlockType;
  /** Type-specific data (text content, image URL, effect params, ...). */
  props: Record<string, unknown>;
  /** Child blocks for container types. */
  children: Block[];
}
