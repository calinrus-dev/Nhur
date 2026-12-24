import { useState } from "react";
import { View } from "react-native";
import { popularTags } from "@nhur/domain";
import { useContentQuery } from "@/features/content/derived";
import { MainHeader } from "@/features/shell/headers";
import { DiscoverSpaces } from "@/features/spaces/directory-screen";
import { RedeemSheet } from "@/features/spaces/invitations";
import { useRouter } from "@/hooks/use-router";
import { useFormat, useText } from "@/i18n";
import { Button, Chip, Icon, Press, routes, Screen, Section, T, useTheme } from "@/ui";

/** Where to find what one does not know yet: people, Spaces and what is being talked about. */
export function ExploreScreen() {
  const router = useRouter(), theme = useTheme(), { nav: t } = useText(), { number } = useFormat();
  const [redeeming, setRedeeming] = useState(false);
  const tags = useContentQuery("popular-tags", (s) => [s.entries, s.spaces, s.memberships, s.blocked], (s) => popularTags(s));
  return (
    <Screen title={t.places.explore} dock maxWidth={1120} header={<MainHeader title={t.places.explore} />}>
      <Press label={t.searchAll} role="link" pressScale={0.99} onPress={() => router.push(routes.search())} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface }}>
        <Icon name="search" size={19} color={theme.inkMuted} />
        <T variant="callout" tone="muted" style={{ flex: 1 }}>{t.searchAll}</T>
      </Press>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Button variant="glass" icon="key" onPress={() => setRedeeming(true)}>{t.haveCode}</Button>
        <Button variant="glass" icon="plus" href={routes.newSpace()}>{t.newSpace}</Button>
      </View>
      <DiscoverSpaces />
      {tags.length > 0 && (
        <Section title={t.talkedAbout}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tags.map(({ tag, count }) => <Chip key={tag} onPress={() => router.push(routes.search("#" + tag))}>{count > 1 ? `#${tag} · ${number(count)}` : `#${tag}`}</Chip>)}
          </View>
        </Section>
      )}
      <RedeemSheet open={redeeming} onClose={() => setRedeeming(false)} />
    </Screen>
  );
}
