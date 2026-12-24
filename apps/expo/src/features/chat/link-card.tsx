import { Platform, View } from "react-native";
import type { Href } from "expo-router";
import {
  canReadEntry, canReadWikiPage, entryRating, maskIsShut, opensWiki, parseRichText, placedRating, ratingText, spaceRating, veilOf, visibleSpace,
  type ContentRating, type PictureRef, type SocialMessage, type SocialState,
} from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { visibleMask } from "@/features/profile/mask-parts";
import { useSocialSelector } from "@/features/social/social-context";
import { Icon, Picture, Press, T, type IconName } from "@/ui";

const pages = /^\/(entry|space|mask|wiki-page|wiki|chat|member)\?/;
/** Page of the app behind a shared link, or null when it belongs to someone else. */
export function ownAddress(link: string): Href | null {
  const path = /^nhur:/i.test(link)
    ? link.replace(/^nhur:\/*/i, "/")
    : Platform.OS === "web" && typeof window !== "undefined" && link.startsWith(window.location.origin + "/") ? link.slice(window.location.origin.length) : "";
  return pages.test(path) ? (path as Href) : null;
}
const identifier = (address: string, name: string) => {
  const found = new RegExp(`[?&]${name}=([^&#]+)`).exec(address)?.[1];
  try {
    return found && decodeURIComponent(found);
  } catch {
    return undefined;
  }
};
interface Card { picture: PictureRef | null; icon: IconName; kind: string; title: string; line: string }
/** What carries a warning is announced by its title, without its picture or its summary. */
const discreet = (state: SocialState, card: Card, rating: ContentRating | undefined, authorId = ""): Card =>
  rating && veilOf(state, rating, authorId === state.ownerId) !== "none" ? { ...card, picture: null, line: ratingText(rating) } : card;
/** Only what this account can already open is previewed. */
function cardOf(state: SocialState, address: string): Card | null {
  const id = identifier(address, "id");
  if (address.startsWith("/entry?")) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry || !canReadEntry(state, entry)) return null;
    const space = state.spaces.find((item) => item.id === entry.spaceId);
    return discreet(state, { picture: entry.cover ?? (entry.art ? `asset:${entry.art}` : null), icon: "book", kind: "Entrada", title: entry.title, line: [entry.authorName, space?.name].filter(Boolean).join(" · ") }, entryRating(state, entry), entry.authorId);
  }
  if (address.startsWith("/space?")) {
    const space = state.spaces.find((item) => item.id === identifier(address, "space"));
    if (!space || !visibleSpace(state, space)) return null;
    return discreet(state, { picture: space.presentation?.cover ?? `asset:${space.art}`, icon: "spaces", kind: "Entorno", title: space.name, line: space.description }, spaceRating(state, space.id), space.ownerId);
  }
  if (address.startsWith("/mask?")) {
    const mask = state.masks?.find((item) => item.id === id);
    if (!mask || !visibleMask(state, mask) || maskIsShut(state, mask)) return null;
    return discreet(state, { picture: mask.cover ?? mask.avatar, icon: "mask", kind: "Máscara", title: mask.name, line: mask.tagline }, placedRating(state, mask), mask.ownerId);
  }
  if (address.startsWith("/wiki-page?")) {
    const page = state.wikiPages?.find((item) => item.id === id);
    if (!page || !canReadWikiPage(state, page) || !opensWiki(state, page.spaceId, page)) return null;
    return discreet(state, { picture: page.cover, icon: "scroll", kind: "Wiki", title: page.title, line: page.summary }, placedRating(state, page), page.authorId);
  }
  return null;
}
/** Card of the first page of the app that a message links to. */
export function LinkCard({ message, ink, soft }: { message: SocialMessage; ink: string; soft: string }) {
  const link = /nhur:|https?:/i.test(message.body) ? parseRichText(message.body).find((span) => span.link && span.spoiler === undefined && ownAddress(span.link))?.link : undefined;
  const address = link ? ownAddress(link) : null;
  const card = useSocialSelector((s) => (address ? cardOf(s, String(address)) : null));
  if (!address || !card) return null;
  return (
    <Press
      label={`${card.kind}: ${card.title}`}
      href={address}
      pressScale={0.98}
      style={{ width: 256, maxWidth: "100%", marginTop: 7, marginBottom: 4, borderRadius: 13, borderCurve: "continuous", overflow: "hidden", backgroundColor: withAlpha(ink, 0.1) }}
    >
      {card.picture && <Picture source={card.picture} style={{ height: 112 }} />}
      <View style={{ paddingHorizontal: 12, paddingVertical: 10, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon name={card.icon} size={13} color={soft} />
          <T variant="caption" color={soft}>{card.kind}</T>
        </View>
        <T variant="label" weight="semibold" color={ink} numberOfLines={2}>{card.title}</T>
        {!!card.line && <T variant="caption" color={soft} numberOfLines={2}>{card.line}</T>}
      </View>
    </Press>
  );
}
