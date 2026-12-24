import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { AnimatedNumber, Button, Card, Icon, Press, routes, T, useTheme } from "@/ui";
import { StreakFlame } from "./flame";
import { addDays, daysText, nextMilestone } from "./streaks";
import { useVisits } from "./use-visits";

const letters = ["D", "L", "M", "X", "J", "V", "S"];
const letterOf = (day: string) => letters[new Date(`${day}T00:00:00Z`).getUTCDay()];

/** Daily visit to a Space, or to all of them at once without `spaceId`. Renders nothing for someone who has not joined. */
export function CheckInCard({ spaceId }: { spaceId?: string }) {
  const theme = useTheme(), router = useRouter();
  const { today, visits, pending, streak, reward, rescued, done, days, protectedDays, busy, checkIn } = useVisits(spaceId);
  if (!visits.length) return null;
  const next = nextMilestone(streak);
  const detail = rescued
    ? "Ayer no pasaste y no pasa nada: el protector guarda tu racha."
    : done
      ? next ? `A ${daysText(next.from - streak)} de ${next.name}` : "Tu llama ya es una Estrella"
      : streak ? "Pasa hoy y sigue creciendo" : "Enciéndela con tu visita de hoy";
  return (
    <Card glow={done ? 0 : 0.3} style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Press label="Ver tus recompensas" pressScale={0.9} onPress={() => router.push(routes.rewards())}>
          <StreakFlame days={streak} size={60} lit={done} />
        </Press>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {streak > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <AnimatedNumber value={streak} variant="title" />
              <T variant="subheading">{streak === 1 ? "día seguido" : "días seguidos"}</T>
            </View>
          ) : (
            <T variant="subheading">Tu racha empieza hoy</T>
          )}
          <T variant="caption" tone="muted">{detail}</T>
        </View>
        {done && <Icon name="circleCheck" size={24} color={theme.success} />}
      </View>
      <View accessible accessibilityLabel={`${[6, 5, 4, 3, 2, 1, 0].filter((ago) => days.has(addDays(today, -ago))).length} visitas en los últimos siete días`} style={{ flexDirection: "row", gap: 6 }}>
        {[6, 5, 4, 3, 2, 1, 0].map((ago) => {
          const day = addDays(today, -ago), on = days.has(day), covered = protectedDays.includes(day);
          return (
            <View key={day} style={{ flex: 1, alignItems: "center", gap: 5 }}>
              <View style={{ width: "100%", maxWidth: 40, height: 30, borderRadius: theme.radius.xs, alignItems: "center", justifyContent: "center", backgroundColor: on ? theme.washStrong : theme.fill, borderWidth: ago ? 0 : 1.5, borderColor: theme.accentInk }}>
                {(on || covered) && <Icon name={covered ? "shieldCheck" : "flame"} size={15} color={theme.ink} filled={on && !covered} />}
              </View>
              <T variant="micro" tone={ago ? "faint" : "ink"}>{ago ? letterOf(day) : "Hoy"}</T>
            </View>
          );
        })}
      </View>
      {!done && (
        <Button full icon="flame" loading={busy} onPress={() => void checkIn()}>
          {`${!spaceId && pending.length > 1 ? `Fichar en ${pending.length} Entornos` : "Fichar"} · +${reward}`}
        </Button>
      )}
    </Card>
  );
}
