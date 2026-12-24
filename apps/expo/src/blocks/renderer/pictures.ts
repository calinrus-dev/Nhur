import { isSpoiler } from "@nhur/blocks";
import { isContentRating, isPictureRef, type Block, type ContentRating, type PictureRef } from "@nhur/domain";

export interface EntryPicture { source: PictureRef; caption: string; alt: string; rating?: ContentRating }
/** Name of the cover of a picture: opening it in one place opens it in the rest. */
export const pictureVeil = (source: PictureRef) => `picture:${source}`;
const marked = (rating: unknown) => (isContentRating(rating) ? { rating } : {});
export const GALLERY_LAYOUT = "gallery";

/** Pictures of a gallery: a container that keeps its images as references instead of children. */
export function galleryPictures(block: Pick<Block, "type" | "props">): EntryPicture[] {
  const { layout, images } = block.props;
  if (block.type !== "container" || layout !== GALLERY_LAYOUT || !Array.isArray(images)) return [];
  return images.flatMap((image: unknown) => {
    if (typeof image !== "object" || !image) return [];
    const { source, caption, rating } = image as { source?: unknown; caption?: unknown; rating?: unknown };
    const text = typeof caption === "string" ? caption : "";
    return isPictureRef(source) ? [{ source, caption: text, alt: text, ...marked(rating) }] : [];
  });
}
function imagePicture({ props }: Pick<Block, "props">): EntryPicture[] {
  const source = typeof props.localMediaId === "string" ? `local:${props.localMediaId}` : props.url;
  if (!isPictureRef(source)) return [];
  const alt = typeof props.alt === "string" ? props.alt : "";
  return [{ source, alt, caption: typeof props.caption === "string" ? props.caption : alt, ...marked(props.rating) }];
}
/** Every picture of a document in reading order. What is folded or needs unlocking is left out. */
export const documentPictures = (blocks: readonly Block[]): EntryPicture[] =>
  blocks.flatMap((block) =>
    block.type === "image" ? imagePicture(block) : block.type === "container" && !isSpoiler(block) ? [...galleryPictures(block), ...documentPictures(block.children)] : [],
  );
