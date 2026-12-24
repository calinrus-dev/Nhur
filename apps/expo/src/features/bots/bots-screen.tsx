import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { saveBotConfiguration, type BotConfiguration, type BotTool } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Card, Chip, Empty, Field, Notice, Row, Screen, ScreenHeader, ScrollRow, Section, Segmented, Switch, T, toast } from "@/ui";
import { canConfigureBots } from "./access";

const tools: { id: BotTool; label: string; description: string }[] = [
  { id: "read_entries", label: "Leer Entradas", description: "Solo contenido al que tiene acceso." },
  { id: "search_content", label: "Buscar", description: "Buscar en el catálogo del Entorno." },
  { id: "send_messages", label: "Responder en chats", description: "Publicar texto como bot identificado." },
  { id: "draft_entries", label: "Preparar borradores", description: "Requiere revisión humana para publicar." },
  { id: "moderate_content", label: "Proponer moderación", description: "Sin sanciones automáticas: confirma quien administra." },
];
const providers = [
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "custom", label: "Otro" },
] as const;

const newBot = (ownerId: string): BotConfiguration => ({
  id: randomUUID(),
  name: "",
  ownerId,
  spaceId: null,
  systemPrompt: "",
  provider: "openai",
  model: "",
  tools: ["read_entries", "search_content"],
  textEnabled: true,
  voiceEnabled: false,
  enabled: false,
});

export function BotStudio() {
  return (
    <Screen title="Mis bots" header={<ScreenHeader title="Mis bots" fallback="/settings" />}>
      <Studio />
    </Screen>
  );
}

function Studio() {
  const { demo } = useSocialStatus();
  const { update } = useSocialActions();
  const ownerId = useSocialSelector((s) => s.ownerId);
  const bots = useSocialSelector((s) => s.bots ?? []);
  const spaces = useSocialSelector((s) => s.spaces.filter((space) => space.ownerId === s.ownerId || space.admins?.includes(s.ownerId)));
  const [draft, setDraft] = useState(() => newBot(ownerId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!canConfigureBots(ownerId, demo))
    return <Empty icon="lock" title="Sin acceso" body="El estudio de bots está reservado al propietario de Nhur." action={{ children: "Ir a Global", href: "/global" }} />;

  const patch = (value: Partial<BotConfiguration>) => setDraft((current) => ({ ...current, ...value }));
  const select = (bot: BotConfiguration) => {
    setDraft(bot);
    setError("");
  };
  async function save() {
    setBusy(true);
    const result = await update((s) => {
      const next = saveBotConfiguration(s, draft, s.ownerId);
      if (!next.ok) throw next.error;
      return next.value;
    });
    setBusy(false);
    setError(result.ok ? "" : result.error.message);
    if (result.ok) toast.success("Configuración guardada. El bot sigue desconectado.");
  }
  return (
    <>
      <Notice>Configuración local: el servicio de IA, la bóveda de claves y las herramientas todavía no están conectados.</Notice>
      <ScrollRow label="Tus bots">
        {bots.map((bot) => (
          <Chip key={bot.id} icon="bot" selected={draft.id === bot.id} onPress={() => select(bot)}>{bot.name}</Chip>
        ))}
        <Chip icon="plus" selected={!bots.some((bot) => bot.id === draft.id)} onPress={() => select(newBot(ownerId))}>Nuevo bot</Chip>
      </ScrollRow>
      <Section title="Identidad y alcance">
        <Card>
          <Field label="Nombre" value={draft.name} maxLength={80} counter placeholder="Nombre del asistente" onChangeText={(name) => patch({ name })} />
          <T variant="label" tone="muted">Dónde trabaja</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Chip icon="user" selected={!draft.spaceId} onPress={() => patch({ spaceId: null })}>Personal</Chip>
            {spaces.map((space) => (
              <Chip key={space.id} selected={draft.spaceId === space.id} onPress={() => patch({ spaceId: space.id })}>{space.name}</Chip>
            ))}
          </View>
          <View>
            <Row icon="chat" title="Texto" right={<Switch label="Texto" value={draft.textEnabled} onChange={(textEnabled) => patch({ textEnabled })} />} />
            <Row icon="mic" title="Voz y vídeo" right={<Switch label="Voz y vídeo" value={draft.voiceEnabled} onChange={(voiceEnabled) => patch({ voiceEnabled })} />} />
          </View>
        </Card>
      </Section>
      <Section title="Proveedor e instrucciones">
        <Card>
          <Segmented label="Proveedor" options={providers} value={draft.provider} onChange={(provider) => patch({ provider })} />
          <Field label="Modelo" value={draft.model} maxLength={100} autoCapitalize="none" autoCorrect={false} placeholder="ID del modelo" onChangeText={(model) => patch({ model })} />
          <Field label="Instrucciones del sistema" multiline value={draft.systemPrompt} maxLength={8000} counter placeholder="Qué hace, cómo responde y cuándo debe pedir revisión…" onChangeText={(systemPrompt) => patch({ systemPrompt })} />
          <Field label="Clave de API" editable={false} secureTextEntry icon="key" placeholder="Al conectar la bóveda del servidor" hint="La configuración no contiene secretos. Las claves se guardarán cifradas en el servidor, con permisos y revocación." />
        </Card>
      </Section>
      <Section title="Herramientas permitidas" subtitle="Las instrucciones no conceden permisos.">
        <Card style={{ gap: 2 }}>
          {tools.map((tool) => (
            <Row
              key={tool.id}
              title={tool.label}
              subtitle={tool.description}
              right={
                <Switch
                  label={tool.label}
                  value={draft.tools.includes(tool.id)}
                  onChange={(on) => patch({ tools: on ? [...draft.tools, tool.id] : draft.tools.filter((id) => id !== tool.id) })}
                />
              }
            />
          ))}
        </Card>
      </Section>
      {!!error && <Notice tone="danger">{error}</Notice>}
      {!demo && <Notice tone="warning">Guardar solo está disponible en la demostración.</Notice>}
      <Button full loading={busy} disabled={!demo || !draft.name.trim() || !draft.model.trim()} onPress={() => void save()}>Guardar configuración</Button>
    </>
  );
}
