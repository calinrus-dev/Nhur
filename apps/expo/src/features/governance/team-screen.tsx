import { useState } from "react";
import { hasSpacePermission, isStanding, type SocialSpace } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import { useNow } from "@/hooks/use-now";
import { Button, Empty, PageTabs, routes, Screen, ScreenHeader, Section, T } from "@/ui";
import { Inbox } from "./desk";
import { FiltersPanel } from "./filters-panel";
import { MeasureCard } from "./person-file";
import { useDesk, useMeasures } from "./queries";

type Tab = "inbox" | "measures" | "filters";
/** Moderation of a Space: what waits, what is in force and the filters. */
export function TeamScreen({ space }: { space: SocialSpace }) {
  const now = useNow(false), waiting = useDesk(space.id, now).length;
  const manages = useSocialSelector((s) => hasSpacePermission(s, space, "manage_space"));
  const [tab, setTab] = useState<Tab>("inbox");
  return (
    <Screen
      title="Moderación"
      spaceId={space.id}
      maxWidth={tab === "inbox" ? 1040 : 760}
      header={<ScreenHeader title="Moderación" subtitle={space.name} fallback={routes.space(space.id)} />}
      sticky={<PageTabs label="Partes de la moderación" value={tab} onChange={setTab} options={[{ value: "inbox", label: "Bandeja", icon: "inbox", badge: waiting }, { value: "measures", label: "Medidas", icon: "gavel" }, ...(manages ? [{ value: "filters", label: "Filtros", icon: "filter" } as const] : [])]} />}
    >
      {tab === "inbox" && <Inbox space={space} />}
      {tab === "measures" && <Measures space={space} now={now} />}
      {tab === "filters" && <FiltersPanel space={space} />}
    </Screen>
  );
}
const PAGE = 20;
function Measures({ space, now }: { space: SocialSpace; now: number }) {
  const measures = useMeasures(space.id), [shown, setShown] = useState(PAGE);
  const live = measures.filter((item) => isStanding(item, now)), past = measures.filter((item) => !isStanding(item, now));
  if (!measures.length) return <Empty icon="shieldCheck" title="Ninguna medida" body="Nadie ha tenido un aviso ni una sanción aquí." />;
  return (
    <>
      <Section title="En vigor">
        {live.map((item) => <MeasureCard key={item.id} measure={item} person />)}
        {!live.length && <T variant="callout" tone="muted">Nadie está en silencio ni vetado.</T>}
      </Section>
      {past.length > 0 && (
        <Section title="Anteriores">
          {past.slice(0, shown).map((item) => <MeasureCard key={item.id} measure={item} person />)}
          {past.length > shown && <Button variant="glass" full onPress={() => setShown(shown + PAGE)}>Ver más</Button>}
        </Section>
      )}
    </>
  );
}
