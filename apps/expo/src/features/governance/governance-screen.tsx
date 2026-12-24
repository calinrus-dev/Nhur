import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { canOpenSpace, canReadLog, governanceOf, hasSpacePermission, type SocialSpace } from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { Unavailable } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector } from "@/features/social/social-context";
import { Button, Card, Empty, IconButton, PageTabs, routes, Screen, ScreenHeader, Section, T, type IconName } from "@/ui";
import { CharterEditor } from "./charter-editor";
import { MeasureLog } from "./log";
import { MyMeasures } from "./my-measures";
import { ClosingNotice, Ownership, OwnershipInvite } from "./ownership";
import type { GovernanceTab } from "./parts";
import { useCharter } from "./queries";
import { RuleLine, RulesNews } from "./rules";
import { GovernanceSettingsSheet, Votes } from "./votes";

const tabNames: Record<GovernanceTab, { label: string; icon: IconName }> = {
  rules: { label: "Normas", icon: "book" }, votes: { label: "Votaciones", icon: "poll" }, log: { label: "Registro", icon: "history" }, owner: { label: "Propiedad", icon: "key" },
};
/** Rules, votes and log of a Space, for its members. The desk of the team is in Moderation. */
export function GovernanceScreen() {
  const params = useLocalSearchParams<{ space?: string; tab?: string }>(), spaceId = params.space ?? "";
  const found = useSpace(spaceId), ready = useAreaReady("governance");
  const space = useSocialSelector((s) => !!found && canOpenSpace(s, found)) ? found : undefined;
  const can = useSocialSelector((s) => {
    const found = s.spaces.find((item) => item.id === spaceId), inside = !!found && s.memberships.includes(spaceId);
    return {
      owner: found?.ownerId === s.ownerId, manage: !!found && hasSpacePermission(s, found, "manage_space"), log: !!found && canReadLog(s, found),
      votes: inside && (governanceOf(s, spaceId).votes.on || !!s.proposals?.some((item) => item.spaceId === spaceId)),
    };
  });
  const tabs = (["rules", "votes", "log", "owner"] as const).filter((tab) => tab === "rules" || (ready && can[tab]));
  const [chosen, setChosen] = useState(params.tab), [settings, setSettings] = useState(false);
  const tab = tabs.find((item) => item === chosen) ?? "rules";
  return (
    <Screen
      title="Normas y votaciones"
      spaceId={spaceId}
      sticky={space && tabs.length > 1 ? <PageTabs label="Partes del gobierno del Entorno" options={tabs.map((value) => ({ value, ...tabNames[value] }))} value={tab} onChange={setChosen} /> : undefined}
      header={<ScreenHeader title="Normas y votaciones" subtitle={space?.name} fallback={space ? routes.space(spaceId) : undefined} right={ready && can.manage && <IconButton icon="sliders" label="Cómo se gobierna" onPress={() => setSettings(true)} />} />}
    >
      {!space ? (
        <Unavailable target={{ kind: "space", id: spaceId }}>
          <Empty icon="book" title="Entorno no disponible" body="Puede que ya no exista." action={{ children: "Ver Entornos", href: routes.spaces() }} />
        </Unavailable>
      ) : (
        <>
          <ClosingNotice spaceId={spaceId} />
          {ready && <OwnershipInvite space={space} />}
          {tab === "rules" && <Rules space={space} editable={ready && can.manage} />}
          {tab === "votes" && <Votes space={space} />}
          {tab === "log" && <MeasureLog space={space} />}
          {tab === "owner" && <Ownership space={space} />}
          {ready && <GovernanceSettingsSheet space={space} open={settings} onClose={() => setSettings(false)} />}
        </>
      )}
    </Screen>
  );
}
function Rules({ space, editable }: { space: SocialSpace; editable: boolean }) {
  const charter = useCharter(space.id)!, ready = useAreaReady("governance");
  const [editing, setEditing] = useState(false);
  return (
    <>
      <RulesNews space={space} />
      {ready && <MyMeasures spaceId={space.id} />}
      <Section title="Normas" action={editable && <Button size="sm" variant="ghost" icon={editing ? "check" : "edit"} onPress={() => setEditing(!editing)}>{editing ? "Listo" : "Editar"}</Button>}>
        {editing ? <CharterEditor space={space} /> : charter.rules.length ? (
          <Card style={{ gap: 18 }}>{charter.rules.map((rule, index) => <RuleLine key={rule.id} rule={rule} index={index} />)}</Card>
        ) : <T variant="callout" tone="muted">Este Entorno todavía no tiene normas escritas.</T>}
      </Section>
    </>
  );
}
