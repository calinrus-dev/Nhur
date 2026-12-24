import { View } from "react-native";
import { useText } from "@/i18n";
import { changeEffects, comboOf, effectCombos, useEffects, type EffectCombo } from "@/hooks/use-effects";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Card, Chip, Row, Switch, T } from "@/ui";

const combos = Object.keys(effectCombos) as EffectCombo[];
/** Glass, light and motion, each on its own, and the combinations that have a name. */
export function EffectsControl() {
  const { effects, chosen } = useEffects(), reduced = useReducedMotion(), { effects: t } = useText().settings;
  const combo = comboOf(effects);
  return (
    <View style={{ gap: 10 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t.title} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {combos.map((name) => <Chip key={name} selected={combo === name} onPress={() => changeEffects(effectCombos[name])}>{t.combos[name]}</Chip>)}
      </View>
      <View style={{ marginHorizontal: -8 }}>
        {(["glass", "glow", "motion"] as const).map((effect) => (
          <Row
            key={effect}
            title={t[effect].title}
            subtitle={effect === "motion" && reduced ? t.motionReduced : t[effect].line}
            right={<Switch label={t[effect].title} value={effects[effect]} onChange={(on) => changeEffects({ ...effects, [effect]: on })} />}
          />
        ))}
      </View>
      {!chosen && <T variant="caption" tone="muted">{t.byDevice}</T>}
    </View>
  );
}
export function EffectsCard() {
  const { effects: t } = useText().settings;
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <T variant="subheading">{t.title}</T>
        <T variant="caption" tone="muted">{t.line}</T>
      </View>
      <EffectsControl />
    </Card>
  );
}
