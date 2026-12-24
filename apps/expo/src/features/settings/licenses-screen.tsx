import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { openLink } from "@/features/profile/pins";
import { useText } from "@/i18n";
import { Button, Card, Row, Screen, ScreenHeader, Section, Sheet, T, useTheme } from "@/ui";

/** Written by `scripts/notices.mjs`. */
interface Notices {
  packages: { name: string; version: string; licence: string; copyright: string[]; /** Places in the other list. */ texts: number[]; /** Only for the ones without a text of their own. */ home?: string }[];
  texts: { kind: string; text: string }[];
}
/** Where the code of this installation is. Whoever changes Nhur and offers it to others points it at their own. */
const source = process.env.EXPO_PUBLIC_SOURCE_URL?.trim();

/** Every licence with the packages that use it. They are a few texts for more than a hundred packages. */
function groups({ packages, texts }: Notices) {
  const kinds = [...new Set(texts.map((text) => text.kind))].map((kind) => ({
    kind,
    parts: texts.flatMap((text, id) => (text.kind === kind ? [{ text: text.text, packages: packages.filter((item) => item.texts.includes(id)) }] : [])),
  }));
  const count = (group: (typeof kinds)[number]) => new Set(group.parts.flatMap((part) => part.packages)).size;
  return {
    kinds: kinds.map((group) => ({ ...group, count: count(group) })).sort((a, b) => b.count - a.count),
    bare: packages.filter((item) => !item.texts.length),
  };
}
const named = ({ name, version }: Notices["packages"][number]) => (version ? `${name} ${version}` : name);

export function LicensesScreen() {
  const theme = useTheme(), { licences: t } = useText().settings;
  const [notices, setNotices] = useState<Notices | null>(null), [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    void import("./notices.json").then((file) => here && setNotices(file.default));
    return () => {
      here = false;
    };
  }, []);
  const found = notices && groups(notices), shown = found?.kinds.find((group) => group.kind === open);
  return (
    <Screen title={t.title} header={<ScreenHeader title={t.title} fallback="/settings" />}>
      <Card style={{ gap: 12 }}>
        <T variant="heading">{t.open}</T>
        <T variant="callout" tone="muted">{t.openLine}</T>
        {source && <Button variant="glass" icon="link" onPress={() => void openLink(source)}>{t.source}</Button>}
      </Card>
      <Section title={t.made} subtitle={t.madeLine}>
        {found ? (
          <Card style={{ padding: 8 }}>
            {found.kinds.map((group) => <Row key={group.kind} icon="book" title={group.kind} subtitle={t.pieces(group.count)} onPress={() => setOpen(group.kind)} />)}
          </Card>
        ) : <ActivityIndicator color={theme.accent} />}
        {!!found?.bare.length && (
          <Card style={{ gap: 8 }}>
            <T variant="caption" tone="muted">{t.bare}</T>
            {found.bare.map((item) => <T key={named(item)} variant="caption" selectable>{[named(item), item.licence, item.home].filter(Boolean).join(" · ")}</T>)}
          </Card>
        )}
      </Section>
      <Sheet open={!!shown} onClose={() => setOpen(null)} size="tall" title={shown?.kind ?? ""} subtitle={shown && t.pieces(shown.count)}>
        {shown?.parts.map(({ text, packages }) => (
          <View key={text} style={{ gap: 14 }}>
            <T variant="caption" tone="muted" selectable>{packages.map((item) => [named(item), ...item.copyright].join("\n")).join("\n\n")}</T>
            <T variant="caption" selectable style={{ padding: 14, borderRadius: theme.radius.md, backgroundColor: theme.raised }}>{text}</T>
          </View>
        ))}
      </Sheet>
    </Screen>
  );
}
