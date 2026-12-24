import { View } from "react-native";
import { appealRoute, FILTERS_ACTOR, type MeasureCase } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import { useSpace } from "@/data/social/selectors";
import { useNow } from "@/hooks/use-now";
import { Card, Icon, T, useTheme, type IconName } from "@/ui";
import { endText, longDate, measureInfo, outcomeInfo } from "./labels";
import { Quote } from "./parts";

function Fact({ icon, name, children }: { icon: IconName; name: string; children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 11 }}>
      <View style={{ marginTop: 2 }}><Icon name={icon} size={17} /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="caption" tone="muted">{name}</T>
        <T variant="callout">{children}</T>
      </View>
    </View>
  );
}
/** What the person affected reads: what, why, until when and how to ask for a review. The same piece serves as the preview. */
export function MeasureNotice({ measure }: { measure: MeasureCase }) {
  const theme = useTheme(), now = useNow(false), space = useSpace(measure.spaceId);
  const outside = useSocialSelector((s) => appealRoute(s, measure) === "operators");
  const info = measureInfo[measure.kind], decision = measure.appeal?.decision;
  const automatic = measure.actorId === FILTERS_ACTOR;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
          <Icon name={measure.lifted ? "circleCheck" : info.icon} size={20} color={theme.accentInk} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="subheading">{measure.lifted ? "Ya no tienes esta medida" : info.title}</T>
          <T variant="caption" tone="muted">{[space?.name, longDate(measure.at)].filter(Boolean).join(" · ")}</T>
        </View>
      </View>
      {measure.content && !!measure.content.excerpt && (
        <View style={{ gap: 6 }}>
          <T variant="caption" tone="muted">{measure.lifted ? "Ha vuelto a su sitio" : measure.content.kind === "message" ? "Retiramos este mensaje" : "Ocultamos esta Entrada"}</T>
          <Quote lines={4}>{measure.content.excerpt}</Quote>
        </View>
      )}
      <Fact icon="chat" name="Por qué">{measure.reason || "Aquí se leerá tu motivo."}</Fact>
      {!automatic && <Fact icon="book" name="Norma">{measure.ruleTitle || "Ninguna norma escrita lo recoge"}</Fact>}
      {(measure.kind === "mute" || measure.kind === "ban") && <Fact icon="clock" name="Hasta cuándo">{endText(measure, now)}</Fact>}
      {measure.kind === "kick" && <Fact icon="login" name="Y ahora">Puedes volver a entrar cuando quieras.</Fact>}
      {!!measure.lifted?.reason && !decision && <Fact icon="undo" name="Por qué se ha retirado">{measure.lifted.reason}</Fact>}
      {measure.appeal ? (
        <>
          <Fact icon="reply" name="Lo que pediste">{measure.appeal.text}</Fact>
          {decision ? (
            <Fact icon="gavel" name={outcomeInfo[decision.outcome].told}>{decision.alone ? `${decision.reply} Lo ha decidido la propiedad porque no hay nadie más en el equipo.` : decision.reply}</Fact>
          ) : (
            <Fact icon="timer" name="En revisión">{outside ? "La está mirando alguien de fuera del Entorno." : "La está mirando otra persona del equipo."}</Fact>
          )}
        </>
      ) : !measure.lifted && (
        <Fact icon="shield" name="Si no te parece justo">{`Puedes pedir una revisión durante 30 días. La hará ${outside ? "alguien de fuera del Entorno" : "otra persona, no quien lo decidió"}.`}</Fact>
      )}
    </Card>
  );
}
