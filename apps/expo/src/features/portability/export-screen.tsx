import { View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { canManageSpace } from "@nhur/domain";
import { useMySpaces } from "@/data/social/selectors";
import { useSocialSelector } from "@/features/social/social-context";
import { Card, Row, Screen, ScreenHeader, Section, SpaceIcon, T } from "@/ui";
import { openExport } from "./export-sheet";
import { PendingTransfer } from "./transfer-sheet";

export function ExportScreen() {
  const router = useRouter(), spaces = useMySpaces();
  const led = useSocialSelector((s) => s.spaces.filter((space) => canManageSpace(s, space.id)).map((space) => space.id));
  const ordered = [...spaces].sort((a, b) => Number(led.includes(b.id)) - Number(led.includes(a.id)));
  return (
    <Screen title="Tus datos" header={<ScreenHeader title="Tus datos" fallback="/settings" />}>
      <PendingTransfer />
      <T variant="callout" tone="muted">Lo que haces en Nhur es tuyo. Guárdalo cuando quieras: se lee en cualquier navegador y puedes volver a traerlo.</T>
      <Card style={{ padding: 8 }}>
        <Row icon="user" title="Guardar tu cuenta" subtitle="Tu perfil, tus Entradas, tus Máscaras y tus chats" onPress={() => openExport({ kind: "account" })} />
        <Row icon="upload" title="Traer una copia" subtitle="Crea un Entorno o recupera Máscaras, Entradas y wiki" onPress={() => router.push("/import" as Href)} />
      </Card>
      {ordered.length > 0 && (
        <Section title="Tus Entornos" subtitle="Los Canales van con su Entorno">
          <Card style={{ padding: 8 }}>
            {ordered.map((space) => (
              <View key={space.id}>
                <Row left={<SpaceIcon space={space} size={38} />} title={space.name} subtitle={led.includes(space.id) ? "Entero" : "Lo tuyo y los Canales que lees"} onPress={() => openExport({ kind: "space", id: space.id })} />
              </View>
            ))}
          </Card>
        </Section>
      )}
    </Screen>
  );
}
