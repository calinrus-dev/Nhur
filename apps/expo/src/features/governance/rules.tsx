import { useState } from "react";
import { View } from "react-native";
import { create } from "zustand";
import { charterChanges, pendingCharter, type CharterRule, type SocialSpace } from "@nhur/domain";
import { useIsMember, useSpace } from "@/data/social/selectors";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector } from "@/features/social/social-context";
import { Badge, Button, Press, Sheet, T, Icon, useTheme } from "@/ui";
import { longDate } from "./labels";
import { stamp, useAct } from "./parts";
import { useCharter } from "./queries";

export function RuleLine({ rule, index, badge, was }: { rule: CharterRule; index?: number; badge?: string; was?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 13 }}>
      {index !== undefined && <T variant="subheading" tone="accent" style={{ minWidth: 18 }}>{index + 1}</T>}
      <View style={{ flex: 1, gap: 3 }}>
        {!!badge && <Badge>{badge}</Badge>}
        <T variant="subheading">{rule.title}</T>
        {!!rule.detail && <T variant="callout" tone="muted">{rule.detail}</T>}
        {!!rule.example && <T variant="caption" tone="muted">{`Por ejemplo: ${rule.example}`}</T>}
        {!!was && <T variant="caption" tone="faint">{`Antes: ${was}`}</T>}
      </View>
    </View>
  );
}
/** Records that this account agrees with the current rules. */
function useAccept(space: SocialSpace) {
  const act = useAct(), ready = useAreaReady("governance"), charter = useCharter(space.id);
  return async () => !ready || !charter || act({ type: "charter_accept", spaceId: space.id, version: charter.version, at: stamp() });
}
/**
 * Rules before joining, agreed to in one step. `onAccept` is what comes next, usually joining.
 * Without rules there is nothing to agree to, so the caller can skip it.
 */
export function RulesSheet({ space, open = true, onAccept, onClose, action = "De acuerdo, entrar" }: { space: SocialSpace; open?: boolean; onAccept: () => unknown; onClose?: () => void; action?: string }) {
  const accept = useAccept(space), charter = useCharter(space.id);
  const [busy, setBusy] = useState(false);
  async function agree() {
    setBusy(true);
    if (await accept()) await onAccept();
    setBusy(false);
  }
  return (
    <Sheet open={open} onClose={() => onClose?.()} title="Aquí nos tratamos así" subtitle={space.name} footer={<Button full loading={busy} onPress={() => void agree()}>{action}</Button>}>
      {charter?.rules.map((rule, index) => <RuleLine key={rule.id} rule={rule} index={index} />)}
      {!charter?.rules.length && <T variant="callout" tone="muted">Este Entorno todavía no tiene normas escritas.</T>}
    </Sheet>
  );
}

const useNews = create<{ spaceId: string; open: boolean }>(() => ({ spaceId: "", open: false }));
/** Opens what has changed in the rules since this account agreed to them. */
export const openRuleChanges = (spaceId: string) => useNews.setState({ spaceId, open: true });
export function RuleChangesHost() {
  const { spaceId, open } = useNews(), space = useSpace(spaceId);
  return space ? <RuleChanges space={space} open={open} onClose={() => useNews.setState({ open: false })} /> : null;
}
function RuleChanges({ space, open, onClose }: { space: SocialSpace; open: boolean; onClose: () => void }) {
  const charter = useCharter(space.id)!, accept = useAccept(space);
  const since = useSocialSelector((s) => pendingCharter(s, space));
  // Once agreed, the sheet still needs what it was showing while it leaves.
  const [last, setLast] = useState(since);
  if (since !== null && since !== last) setLast(since);
  const { added, changed, removed } = charterChanges(charter, last ?? charter.version);
  return (
    <Sheet open={open} onClose={onClose} title="Qué cambia en las normas" subtitle={[space.name, charter.at && longDate(charter.at)].filter(Boolean).join(" · ")} footer={<Button full onPress={() => void accept().then((done) => done && onClose())}>De acuerdo</Button>}>
      {!!charter.note && <T variant="callout">{charter.note}</T>}
      {added.map((rule) => <RuleLine key={rule.id} rule={rule} badge="Nueva" />)}
      {changed.map(({ before, after }) => <RuleLine key={after.id} rule={after} badge="Cambia" was={[before.title, before.detail].filter(Boolean).join(": ")} />)}
      {removed.map((rule) => <RuleLine key={rule.id} rule={rule} badge="Ya no está" />)}
      {!added.length && !changed.length && !removed.length && <T variant="callout" tone="muted">Ya estás al día.</T>}
    </Sheet>
  );
}
/** Line for members when the rules change. It never covers nor blocks anything, and goes away once agreed. */
export function RulesNews({ space }: { space: SocialSpace }) {
  const theme = useTheme(), ready = useAreaReady("governance"), member = useIsMember(space.id);
  const pending = useSocialSelector((s) => pendingCharter(s, space) !== null);
  if (!ready || !member || !pending) return null;
  return (
    <Press label="Han cambiado las normas. Ver qué cambia" onPress={() => openRuleChanges(space.id)} pressScale={0.985} style={{ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 48, paddingHorizontal: 14, borderRadius: theme.radius.md, backgroundColor: theme.wash }}>
      <Icon name="scrollText" size={18} color={theme.accentInk} />
      <T variant="label" style={{ flex: 1 }}>Han cambiado las normas</T>
      <T variant="caption" tone="accent" weight="semibold">Ver qué cambia</T>
    </Press>
  );
}
