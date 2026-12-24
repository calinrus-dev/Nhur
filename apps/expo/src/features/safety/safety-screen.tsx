import { View } from "react-native";
import { Card, Icon, Screen, ScreenHeader, Section, T, useTheme, type IconName } from "@/ui";
import { HelpLines } from "./help-lines";

const never = [
  "Nada sexual con menores: ni imágenes, ni textos, ni dibujos, ni personajes. Tampoco buscarles, pedirles fotos o llevarles a otra app.",
  "Nada de sexo explícito, tampoco entre adultos ni con aviso.",
  "Nada de amenazas, acoso, odio o de animar a alguien a hacerse daño.",
  "Nada de publicar datos o fotos íntimas de otra persona.",
  "Nada ilegal, ni estafas, ni hacerse pasar por alguien.",
];
const care: { icon: IconName; title: string; text: string }[] = [
  { icon: "user", title: "Desde los 14", text: "Para tener cuenta hay que haber cumplido 14 años. Tu fecha de nacimiento es privada." },
  { icon: "eyeOff", title: "Avisos", text: "Quien publica dice para quién es: para todos, +16 o +18. Lo delicado se tapa y tú decides si lo abres. Si falta un aviso, el equipo puede ponerlo." },
  { icon: "lock", title: "Lo +18", text: "No basta con decir que eres mayor: hay que comprobarlo. Mientras no haya una forma segura de hacerlo, está cerrado." },
  { icon: "shield", title: "Si eres menor", text: "Solo te escribe quien tú aceptas, tu perfil no está a la vista de desconocidos, no hay compras y por la noche los avisos no suenan." },
  { icon: "mask", title: "En el rol", text: "Una Máscara es un personaje. Las normas valen igual, y responde siempre la cuenta que lo lleva." },
];
const steps = [
  "Toca los tres puntos, o mantén pulsado un mensaje, y elige Denunciar.",
  "Di qué pasa. Puedes bloquear a esa persona a la vez.",
  "Lo lee una persona: el equipo del Entorno o, si va sobre ese equipo o es privado, quien lleva Nhur. Quien lo hizo no sabrá que has sido tú.",
];
/** Public page: it can be read without an account. */
export function SafetyScreen() {
  const theme = useTheme();
  return (
    <Screen title="Normas y cuidado" header={<ScreenHeader title="Normas y cuidado" fallback="/" />}>
      <View style={{ gap: 6 }}>
        <T variant="display">Que nadie lo pase mal aquí</T>
        <T tone="muted">Esto vale en todo Nhur. Cada Entorno puede añadir normas, pero no quitar estas.</T>
      </View>
      <Section title="Lo que no se permite">
        <Card>
          {never.map((text) => (
            <View key={text} style={{ flexDirection: "row", gap: 11 }}>
              <Icon name="ban" size={18} color={theme.danger} />
              <T variant="callout" style={{ flex: 1 }}>{text}</T>
            </View>
          ))}
        </Card>
      </Section>
      <Section title="Cómo te cuidamos">
        <Card>
          {care.map(({ icon, title, text }) => (
            <View key={title} style={{ flexDirection: "row", gap: 12 }}>
              <Icon name={icon} size={20} color={theme.accentInk} />
              <View style={{ flex: 1, gap: 1 }}>
                <T variant="label" weight="semibold">{title}</T>
                <T variant="callout" tone="muted">{text}</T>
              </View>
            </View>
          ))}
        </Card>
      </Section>
      <Section title="Si ves algo mal">
        <Card>
          {steps.map((text, index) => (
            <View key={text} style={{ flexDirection: "row", gap: 12 }}>
              <T variant="label" weight="semibold" tone="accent">{index + 1}</T>
              <T variant="callout" style={{ flex: 1 }}>{text}</T>
            </View>
          ))}
        </Card>
      </Section>
      <Section title="Ayuda ahora" subtitle="Teléfonos de España. Una denuncia en Nhur no avisa a emergencias.">
        <Card><HelpLines /></Card>
      </Section>
    </Screen>
  );
}
