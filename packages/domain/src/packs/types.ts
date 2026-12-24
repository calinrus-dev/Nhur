import type { ChannelExtras, HomeSection, MaskSection, WikiPage } from "../social/features";
import type { Artwork, SocialChannel, SpaceRole } from "../social/model";
import type { PictureRef, ThemeSpec } from "../social/theme-spec";
import type { ContentRating } from "../safety/types";

/**
 * This area has no operation of its own. Pieces and packs live on the device of whoever keeps them, travel as text or
 * as a file, and using one sends operations that already exist (`create_channel`, `role_save`, `wiki_page_save`…),
 * each with its own checks on the server.
 */
export type PackMutation = never;

/** A role goes by its name: the identifier of another Space means nothing where it lands. */
export interface PieceRoleAccess { role: string; read: boolean; write: boolean }
export interface PieceChannel extends Pick<ChannelExtras, "kind" | "icon" | "cover" | "topic" | "rules" | "theme" | "slowMode" | "features" | "rating">,
  Pick<SocialChannel, "name" | "description" | "access" | "accent" | "customColor"> {
  roles?: PieceRoleAccess[];
}
/** Without a name, its Channels go outside any group. */
export interface PieceChannelGroup { name: string; channels: PieceChannel[] }
export type PieceRole = Omit<SpaceRole, "id" | "memberIds">;
export type PieceWikiPage = Pick<WikiPage, "title" | "summary" | "body" | "infobox" | "tags" | "cover" | "rating">;
export interface PieceWikiCategory { name: string; description: string; icon: string; cover: PictureRef | null; pages: PieceWikiPage[]; children: PieceWikiCategory[] }
/** What a character has besides its sheet. */
export interface PieceMaskLook { tagline: string; color: string; avatar: PictureRef | null; cover: PictureRef | null; rating?: ContentRating }

/** One closed shape for each kind of thing that can be kept, copied and used again. Nothing in them names a person. */
export interface PieceContents {
  /** Serialized block document, like the body of an Entry. */
  blocks: { body: string };
  entry: { title: string; body: string };
  /** With `look` it is a whole character; without it, a sheet to fill in. */
  mask: { description: string; sections: MaskSection[]; look?: PieceMaskLook };
  channel: PieceChannel;
  channels: { groups: PieceChannelGroup[] };
  roles: { roles: PieceRole[] };
  theme: { theme: ThemeSpec };
  home: { sections: HomeSection[]; cover: PictureRef | null; tagline: string; welcome: string };
  details: { description: string; category: string; art: Artwork; rules: string[]; tags: string[]; levels: string[] };
  wiki: { categories: PieceWikiCategory[]; pages: PieceWikiPage[] };
  /** A whole Space without its people. */
  space: { pieces: PlainPiece[] };
}
export type PieceKind = keyof PieceContents;
export type PieceOf<K extends PieceKind> = K extends PieceKind ? { kind: K; name: string; content: PieceContents[K] } : never;
export type PlainPiece = PieceOf<Exclude<PieceKind, "space">>;
export type Piece = PieceOf<PieceKind>;

export interface SavedPiece { id: string; title: string; piece: Piece; updatedAt: string; archived?: boolean }
export interface CopiedPiece { id: string; piece: Piece; /** Space it was copied from: its pictures can only be seen there. */ spaceId: string | null; at: string }
export interface PackContent { title: string; description: string; cover: PictureRef | null; author: string; pieces: Piece[] }
export interface Pack extends PackContent {
  id: string;
  updatedAt: string;
  archived?: boolean;
  /** Made by someone else: it arrives as a code or a file. */
  brought?: boolean;
}

/** Only on this device, like drafts and templates. The server neither keeps nor sends them. */
export interface PackCollections {
  savedPieces?: SavedPiece[];
  packs?: Pack[];
  /** Last things copied, the newest first. */
  copies?: CopiedPiece[];
}
