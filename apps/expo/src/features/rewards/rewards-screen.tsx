import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { levelName, levelProgress, levelsEnabled, type SocialSpace } from "@nhur/domain";
import { useMySpaces } from "@/data/social/selectors";
import { useContentQuery } from "@/features/content/derived";
import { useSocialSelector } from "@/features/social/social-context";
import { Badge, Button, Card, Empty, Icon, IconButton, Press, Progress, Reveal, routes, Row, Screen, ScreenHeader, ScrollRow, Section, SpaceIcon, T, useTheme } from "@/ui";
import { CheckInCard } from "./check-in-card";
import { challengesFor, DAILY_LIMIT } from "./challenges";
import { StreakFlame } from "./flame";
import { addDays, daysText, flameStage, milestones, PROTECTOR_EVERY, type Visit } from "./streaks";
import { useVisits } from "./use-visits";

export function RewardsScreen() {
  const router = useRouter(), daily = useVisits();
  return (
    <Screen title="Recompensas" header={<ScreenHeader title="Recompensas" />}>
      {daily.visits.length ? (
        <>
          <Reveal><CheckInCard /></Reveal>
          <Reveal index={1}><Milestones streak={daily.streak} /></Reveal>
          <Reveal index={2}><Challenges today={daily.today} /></Reveal>
          <Reveal index={3}><Month today={daily.today} days={daily.days} protectedDays={daily.protectedDays} wait={daily.protector.wait} /></Reveal>
          <Reveal index={4}><Places visits={daily.visits} busy={daily.busy} onCheckIn={(id) => void daily.checkIn(id)} /></Reveal>
          <Card style={{ gap: 8 }}>
            <T variant="subheading">Qué se consigue</T>
            <T variant="callout" tone="muted">{`La reputación sube tu nivel en cada Entorno. Cada visita suma de 5 a 15, según tu racha, y participar suma hasta ${DAILY_LIMIT} más al día.`}</T>
            <T variant="callout" tone="muted">Tu llama se ve en tu perfil de cada Entorno y cambia de forma con los días. Si un día no te apetece, no pierdes nada de lo ganado.</T>
          </Card>
        </>
      ) : (
        <Empty icon="flame" title="Tu primera llama te espera" body="Entra en un Entorno y podrás empezar una racha con tus visitas." action={{ children: "Explorar Entornos", onPress: () => router.push(routes.discover()) }} />
      )}
    </Screen>
  );
}

function Milestones({ streak }: { streak: number }) {
  const theme = useTheme(), current = flameStage(streak);
  return (
    <Section title="Tu llama" subtitle={streak ? `Ahora es ${current.name}` : "Crece con los días seguidos"}>
      <ScrollRow label="Hitos de la racha" gap={10}>
        {milestones.map((stage) => {
          const reached = streak >= stage.from;
          return (
            <View
              key={stage.from}
              accessible
              accessibilityLabel={`${stage.name}, ${daysText(stage.from)}. ${reached ? "Conseguida" : `Te faltan ${daysText(stage.from - streak)}`}`}
              style={{ width: 106, alignItems: "center", gap: 6, padding: 12, borderRadius: theme.radius.md, borderWidth: 1, borderColor: stage === current ? theme.accentInk : theme.line, backgroundColor: reached ? theme.wash : theme.glassFill }}
            >
              <View style={{ opacity: reached ? 1 : 0.5 }}><StreakFlame days={stage.from} size={46} lit={reached} /></View>
              <T variant="label" weight="semibold">{stage.name}</T>
              <T variant="caption" tone={reached ? "success" : "muted"}>{reached ? "Conseguida" : `${stage.from} días`}</T>
            </View>
          );
        })}
      </ScrollRow>
    </Section>
  );
}

function Challenges({ today }: { today: string }) {
  const theme = useTheme(), router = useRouter();
  const list = useContentQuery("challenges:" + today, (s) => [s.messages, s.comments, s.entries, s.channels, s.memberships], (s) => challengesFor(s, today));
  const done = list.filter((item) => item.done).length;
  return (
    <Section title="Retos de hoy" subtitle={done === list.length ? "Los tres hechos. Buen día." : "Para cuando te apetezca participar"} action={<Badge>{`${done} de ${list.length}`}</Badge>}>
      <Card style={{ padding: 8, gap: 2 }}>
        {list.map((item) => (
          <Row
            key={item.id}
            icon={item.done ? "check" : item.icon}
            title={item.title}
            subtitle={item.done ? "Hecho" : `+${item.reward} de reputación`}
            right={item.done ? <Icon name="circleCheck" size={20} color={theme.success} /> : undefined}
            onPress={() => router.push(item.href)}
          />
        ))}
      </Card>
    </Section>
  );
}

const weekdays = ["L", "M", "X", "J", "V", "S", "D"];
function Month({ today, days, protectedDays, wait }: { today: string; days: Set<string>; protectedDays: string[]; wait: number }) {
  const theme = useTheme();
  const [back, setBack] = useState(0);
  const [year, month] = today.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 - back, 1)), start = first.toISOString().slice(0, 10);
  const length = new Date(Date.UTC(year, month - back, 0)).getUTCDate(), blank = (first.getUTCDay() + 6) % 7;
  const cells = [...Array<null>(blank).fill(null), ...Array.from({ length }, (_, index) => addDays(start, index))];
  while (cells.length % 7) cells.push(null);
  const count = cells.filter((day) => day && days.has(day)).length;
  const name = first.toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <T variant="subheading">{name[0].toUpperCase() + name.slice(1)}</T>
          <T variant="caption" tone="muted">{count === 1 ? "1 visita" : `${count} visitas`}</T>
        </View>
        <IconButton icon="chevronLeft" label="Mes anterior" onPress={() => setBack(back + 1)} disabled={back >= 11} />
        <IconButton icon="chevronRight" label="Mes siguiente" onPress={() => setBack(back - 1)} disabled={!back} />
      </View>
      <View style={{ gap: 4 }}>
        <View aria-hidden style={{ flexDirection: "row" }}>
          {weekdays.map((day) => <T key={day} variant="micro" tone="faint" align="center" style={{ flex: 1 }}>{day}</T>)}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, week) => (
          <View key={week} style={{ flexDirection: "row" }}>
            {cells.slice(week * 7, week * 7 + 7).map((day, index) => {
              if (!day) return <View key={index} style={{ flex: 1 }} />;
              const on = days.has(day), covered = protectedDays.includes(day);
              return (
                <View key={index} accessible accessibilityLabel={`${Number(day.slice(8))}: ${covered ? "protegido" : on ? "visitado" : "sin visita"}`} style={{ flex: 1, alignItems: "center", paddingVertical: 2 }}>
                  <View style={{ width: 36, height: 36, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: covered ? theme.fill : on ? theme.accent : "transparent", borderWidth: day === today ? 1.5 : 0, borderColor: theme.accentInk }}>
                    {covered ? <Icon name="shieldCheck" size={16} color={theme.ink} /> : <T variant="caption" weight={on ? "semibold" : "regular"} tone={on ? "onAccent" : day > today ? "faint" : "muted"}>{Number(day.slice(8))}</T>}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Icon name={wait ? "shield" : "shieldCheck"} size={20} color={wait ? theme.inkMuted : theme.success} />
        <T variant="caption" tone="muted" style={{ flex: 1 }}>
          {wait ? `Protector usado. Vuelve en ${daysText(wait)}.` : `Protector listo: si te saltas un día, se usa solo al volver al siguiente. Uno cada ${PROTECTOR_EVERY} días.`}
        </T>
      </View>
    </Card>
  );
}

function Places({ visits, busy, onCheckIn }: { visits: Visit[]; busy: boolean; onCheckIn: (spaceId: string) => void }) {
  const spaces = useMySpaces();
  return (
    <Section title="En cada Entorno">
      <Card style={{ padding: 8, gap: 4 }}>
        {visits.map((visit) => {
          const space = spaces.find((item) => item.id === visit.spaceId);
          return space && <Place key={space.id} space={space} visit={visit} busy={busy} onCheckIn={() => onCheckIn(space.id)} />;
        })}
      </Card>
    </Section>
  );
}
function Place({ space, visit, busy, onCheckIn }: { space: SocialSpace; visit: Visit; busy: boolean; onCheckIn: () => void }) {
  const router = useRouter();
  const reputation = useSocialSelector((s) => s.spaceProfiles?.find((row) => row.userId === s.ownerId && row.spaceId === space.id)?.reputation ?? 0);
  const { level, ratio } = levelProgress(reputation), name = levelName(space, level);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 8 }}>
      <Press label={`${space.name}. Nivel ${level}, racha de ${daysText(visit.streak)}`} onPress={() => router.push(routes.space(space.id))} pressScale={0.985} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <SpaceIcon space={space} size={44} />
        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <T variant="label" weight="semibold" numberOfLines={1}>{space.name}</T>
          {levelsEnabled(space) ? (
            <>
              <T variant="caption" tone="muted" numberOfLines={1}>{`Nivel ${level}${name ? ` · ${name}` : ""}`}</T>
              <Progress ratio={ratio} height={5} label={`Progreso en ${space.name}`} />
            </>
          ) : (
            <T variant="caption" tone="muted">{`${reputation.toLocaleString("es-ES")} de reputación`}</T>
          )}
        </View>
        <View style={{ alignItems: "center", width: 34 }}>
          <StreakFlame days={visit.streak} size={26} lit={visit.done} />
          <T variant="micro" tone="muted">{visit.streak}</T>
        </View>
      </Press>
      {!visit.done && <Button size="sm" variant="glass" disabled={busy} onPress={onCheckIn}>{`+${visit.reward}`}</Button>}
    </View>
  );
}
