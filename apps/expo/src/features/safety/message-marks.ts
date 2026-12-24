import { parseMedia, type SocialMessage } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";

interface Marks { byId: Map<string, SocialMessage>; byPicture: Map<string, SocialMessage> }
const known = new WeakMap<SocialMessage[], Marks>();
/** Marked messages of a list, read once for each version of it. There are few, and every picture asks. */
export function messageMarks(messages: SocialMessage[]): Marks {
  let marks = known.get(messages);
  if (!marks) {
    marks = { byId: new Map(), byPicture: new Map() };
    for (const message of messages) {
      if (!message.rating) continue;
      marks.byId.set(message.id, message);
      const media = parseMedia(message.body);
      if (media?.kind === "image") marks.byPicture.set(media.id, message);
    }
    known.set(messages, marks);
  }
  return marks;
}
/** The marked message that holds a picture, wherever that picture is drawn. */
export const usePictureMark = (mediaId: string) => useSocialSelector((s) => messageMarks(s.messages).byPicture.get(mediaId));
export const useMessageMark = (messageId: string) => useSocialSelector((s) => messageMarks(s.messages).byId.get(messageId));
