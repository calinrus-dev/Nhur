import { useRef } from "react";
import { ScrollView, View } from "react-native";
import { identityFor } from "@nhur/domain";
import { BlockRenderer } from "@/blocks/renderer/block-renderer";
import { useOwnerId } from "@/data/social/selectors";
import { AuthorLine } from "@/features/content/author-line";
import { formatInfo } from "@/features/content/formats";
import { useSocialSelector } from "@/features/social/social-context";
import { Badge, Chip, T, useScreen, useScreenScroll } from "@/ui";
import { pageBlocks, useCompose } from "./composer";
import { COVER_HEIGHT, CoverPicture, useCover } from "./cover";
import { readableBlocks, withExtras } from "./document";

/** The page as it will be read, drawn by the same reader. */
export function Preview() {
  const { top, bottom } = useScreen(), onScroll = useScreenScroll(), ownerId = useOwnerId();
  const { title, draft, focus, look, ...page } = useCompose((s) => ({ title: s.title, draft: s.draft, focus: s.focus, look: s.look, order: s.order, blocks: s.blocks }));
  const cover = useCover();
  const name = useSocialSelector((s) => identityFor(s, draft.spaceId, draft.channelId));
  const format = formatInfo[draft.format ?? "blog"], blocks = withExtras(readableBlocks(pageBlocks(page)), { focus, look });
  const scroller = useRef<ScrollView>(null), content = useRef<View>(null);
  const jump = (section: View) => {
    if (content.current) section.measureLayout(content.current, (_x, y) => scroller.current?.scrollTo({ y: y - top, animated: true }), () => {});
  };
  return (
    <ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: cover ? 0 : top + 16, paddingBottom: bottom + 32 }}>
      <View ref={content} collapsable={false}>
      {cover && <CoverPicture source={cover} focus={focus} style={{ height: COVER_HEIGHT + 30 }} />}
      <View style={{ width: "100%", maxWidth: look.width === "full" ? 1080 : 760, alignSelf: "center", paddingHorizontal: 16, gap: 20, marginTop: cover ? -48 : 0 }}>
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
            <Badge icon={format.icon}>{format.label}</Badge>
            {!!draft.category && <Badge>{draft.category}</Badge>}
          </View>
          <T variant="display" tone={title.trim() ? "ink" : "faint"}>{title.trim() || "Sin título"}</T>
        </View>
        <View style={{ flexDirection: "row" }}><AuthorLine userId={ownerId} name={name} spaceId={draft.spaceId} createdAt={draft.updatedAt} /></View>
        {blocks.some((block) => block.type !== "effect") ? <BlockRenderer blocks={blocks} localImageOwner={ownerId} onJump={jump} /> : <T tone="muted">Aquí verás tu Entrada cuando escribas algo.</T>}
        {!!draft.tags?.length && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{draft.tags.map((tag) => <Chip key={tag}>{`#${tag}`}</Chip>)}</View>}
      </View>
      </View>
    </ScrollView>
  );
}
