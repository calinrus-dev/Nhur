import { useState } from "react";
import { View } from "react-native";
import {
  isPlainRating, ratingText, reachesAge, reasonNames, sensitiveReasons, strictestRating, teamFloor,
  type ContentRating, type SensitiveReason,
} from "@nhur/domain";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Chip, Icon, Press, T, useTheme } from "@/ui";
import { openAge } from "./age-gate";
import { useAge } from "./use-age";
import { ageVerifiers } from "./verifier";

const ages = [{ age: 0, label: "Para todos" }, { age: 16, label: "+16" }, { age: 18, label: "+18" }] as const;
const explain = ({ age, reasons }: ContentRating, checks: boolean) =>
  age === 18 ? `${checks ? "Solo para personas adultas que lo hayan comprobado." : "Quedará cerrado para los demás: todavía no hay una forma segura de comprobar la edad."} El sexo explícito no se permite en Nhur.`
    : age === 16 ? "Quien no llegue a los 16 no lo encontrará. El resto lo verá después de un aviso."
      : reasons.length ? "Cualquiera puede verlo, después de un aviso." : "Cualquiera lo ve, sin avisos.";

/** Says who something is for. Folded until it is used, and absent while the server cannot keep it. */
export function RatingField({ value, onChange, floor, title = "Para quién es", open: startsOpen = false }: {
  value: ContentRating | undefined;
  /** Undefined is for everyone. In a patch, send `{ age: 0, reasons: [] }` instead, because JSON drops it. */
  onChange: (rating: ContentRating | undefined) => void;
  /** What the place where it lives already asks for. */
  floor?: ContentRating;
  title?: string;
  open?: boolean;
}) {
  const theme = useTheme(), ready = useAreaReady("age"), { minor, band } = useAge(), { demo } = useSocialStatus();
  const reaches16 = useSocialSelector((s) => reachesAge(s, 16));
  const [open, setOpen] = useState(startsOpen);
  // What the team decided does not change while its author edits.
  const [team] = useState(() => teamFloor(value));
  if (!ready) return null;
  const least = strictestRating(floor, team) ?? { age: 0, reasons: [] };
  const own: ContentRating = { age: value?.age ?? 0, reasons: value?.reasons ?? [] };
  const shown = strictestRating(least, own) ?? own;
  const change = (next: ContentRating) => onChange(isPlainRating(next) ? undefined : next);
  const toggle = (reason: SensitiveReason) =>
    change({ ...own, reasons: own.reasons.includes(reason) ? own.reasons.filter((item) => item !== reason) : [...own.reasons, reason] });
  return (
    <View style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      <Press label={`${title}: ${isPlainRating(shown) ? "para todos" : ratingText(shown)}`} expanded={open} haptic="select" pressScale={0.99} onPress={() => setOpen(!open)} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
        <Icon name="shield" size={20} color={theme.accentInk} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="label">{title}</T>
          <T variant="caption" tone="muted" numberOfLines={2}>{isPlainRating(shown) ? "Para todos" : ratingText(shown)}</T>
        </View>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={18} color={theme.inkFaint} />
      </Press>
      {open && (
        <View style={{ gap: 12, paddingHorizontal: 14, paddingBottom: 14 }}>
          <View accessibilityRole="radiogroup" accessibilityLabel={title} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ages
              .filter(({ age }) => age >= least.age && !(minor && (age === 18 || (age === 16 && !reaches16))))
              .map(({ age, label }) => (
                // Without a date of one's own, asking others for an age would close the door to oneself too.
                <Chip key={age} selected={shown.age === age} onPress={() => (age && band === "unknown" ? openAge() : change({ ...own, age }))}>{label}</Chip>
              ))}
          </View>
          <T variant="caption" tone="muted">{explain(shown, ageVerifiers(demo).length > 0)}</T>
          <T variant="label" tone="muted">Qué tiene</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {sensitiveReasons.map((reason) => (
              <Chip key={reason} selected={shown.reasons.includes(reason)} onPress={least.reasons.includes(reason) ? undefined : () => toggle(reason)}>{reasonNames[reason]}</Chip>
            ))}
          </View>
          {!!team && <T variant="caption" tone="muted">El equipo ha puesto «{ratingText(team)}». Puedes ser más estricto, pero no quitarlo.</T>}
          {!team && !!floor && !isPlainRating(floor) && <T variant="caption" tone="muted">El sitio donde está ya es «{ratingText(floor)}», y vale también para esto.</T>}
        </View>
      )}
    </View>
  );
}
