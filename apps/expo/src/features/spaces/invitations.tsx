import { useEffect, useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { redeemInvite, validInviteCreator, type SocialSpace, type SpaceInvite } from "@nhur/domain";
import { issueInvitation, listInvitations, redeemSpaceCode, revokeInvitation, type InvitationSummary } from "@/data/social/invitations";
import { useOwnerId } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, celebrate, confirm, Field, IconButton, Notice, routes, Row, Segmented, Sheet, Skeleton, T, toast, useTheme } from "@/ui";
import { copyText, shareText } from "./space-bits";

const lifetimes = [{ value: "1", label: "1 hora" }, { value: "24", label: "1 día" }, { value: "168", label: "7 días" }] as const;
const limits = [{ value: "1", label: "1 persona" }, { value: "5", label: "5" }, { value: "25", label: "25" }] as const;

interface Listed extends InvitationSummary { code?: string }
/** Local codes belong to the demonstration; with an account they come from the server, which shows each code once. */
function useInvitations(space: SocialSpace) {
  const { demo } = useSocialStatus(), { update } = useSocialActions(), ownerId = useOwnerId();
  const local = useSocialSelector((s) => (s.invites ?? []).filter((invite) => invite.spaceId === space.id && !invite.revoked));
  const [remote, setRemote] = useState<Result<InvitationSummary[], Failure> | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (demo) return;
    let active = true;
    void listInvitations(ownerId, space.id).then((result) => {
      if (active) setRemote(result);
    });
    return () => {
      active = false;
    };
  }, [demo, ownerId, space.id, version]);
  const now = new Date().toISOString();
  const list: Listed[] | null = demo
    ? local.filter((invite) => invite.expiresAt > now).map((invite) => ({ ...invite, uses: invite.joins.length, maxUses: invite.maxUses ?? 0 }))
    : remote?.ok ? remote.value : null;
  return {
    list,
    problem: remote && !remote.ok ? remote.error.message : null,
    reload: () => setVersion((count) => count + 1),
    async issue(hours: number, uses: number): Promise<Result<string, Failure>> {
      if (!demo) {
        const result = await issueInvitation(ownerId, space.id, hours, uses);
        if (!result.ok) return result;
        setVersion((count) => count + 1);
        return ok(result.value.code);
      }
      const id = randomUUID();
      const invite: SpaceInvite = {
        id, code: id.replace(/-/g, "").slice(0, 10).toUpperCase(), spaceId: space.id, channelId: null, createdBy: ownerId,
        createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + hours * 3_600_000).toISOString(), maxUses: uses, revoked: false, joins: [],
      };
      const result = await update((s) => {
        if (!validInviteCreator(s, invite)) throw new ValidationFailure("Necesitas permiso para invitar a este Entorno.");
        return { ...s, invites: [...(s.invites ?? []), invite] };
      });
      return result.ok ? ok(invite.code) : result;
    },
    async revoke(id: string): Promise<Result<unknown, Failure>> {
      if (demo) return update((s) => ({ ...s, invites: s.invites?.map((invite) => (invite.id === id ? { ...invite, revoked: true } : invite)) }));
      const result = await revokeInvitation(ownerId, space.id, id);
      if (result.ok) setVersion((count) => count + 1);
      return result;
    },
  };
}

export function InviteSheet({ space, open, onClose }: { space: SocialSpace; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Invitar" subtitle={`Quien tenga el código podrá entrar en ${space.name}`}>
      <InviteContent space={space} />
    </Sheet>
  );
}
function InviteContent({ space }: { space: SocialSpace }) {
  const theme = useTheme();
  const { list, problem, reload, issue, revoke } = useInvitations(space);
  const [hours, setHours] = useState<(typeof lifetimes)[number]["value"]>("24");
  const [uses, setUses] = useState<(typeof limits)[number]["value"]>("5");
  const [code, setCode] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const create = async () => {
    setBusy(true);
    setError("");
    const result = await issue(Number(hours), Number(uses));
    setBusy(false);
    if (result.ok) setCode(result.value);
    else setError(result.error.message);
  };
  const remove = async (id: string) => {
    if (!(await confirm({ title: "Anular la invitación", body: "El código dejará de funcionar. Quien ya entró se queda.", action: "Anular", danger: true }))) return;
    const result = await revoke(id);
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Invitación anulada");
  };
  return (
    <>
      <T variant="label" tone="muted">Caduca en</T>
      <Segmented label="Caducidad" options={lifetimes} value={hours} onChange={setHours} />
      <T variant="label" tone="muted">Pueden usarlo</T>
      <Segmented label="Número de usos" options={limits} value={uses} onChange={setUses} />
      {!!error && <Notice tone="danger">{error}</Notice>}
      <Button full icon="key" loading={busy} onPress={() => void create()}>Crear código</Button>
      {code && (
        <View style={{ gap: 12, padding: 16, borderRadius: theme.radius.lg, backgroundColor: theme.wash }}>
          <T variant="caption" tone="muted">Cópialo ahora: no podremos volver a mostrarlo entero.</T>
          <T variant={code.length > 20 ? "callout" : "title"} weight="semibold" selectable align="center">{code}</T>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button variant="glass" icon="copy" style={{ flex: 1 }} onPress={() => void copyText(code, "Código copiado")}>Copiar</Button>
            <Button variant="glass" icon="share" style={{ flex: 1 }} onPress={() => void shareText(`Te invito a ${space.name} en Nhur. Entra con este código:\n${code}`, "Invitación copiada")}>Enviar</Button>
          </View>
        </View>
      )}
      {problem ? (
        <>
          <Notice tone="warning">{problem}</Notice>
          <Button variant="ghost" icon="refresh" onPress={reload}>Volver a intentar</Button>
        </>
      ) : !list ? (
        <Skeleton height={54} />
      ) : (
        list.length > 0 && (
          <View style={{ marginHorizontal: -8 }}>
            <T variant="label" tone="muted" style={{ paddingHorizontal: 8, paddingBottom: 4 }}>Activas</T>
            {list.map((invite) => (
              <Row
                key={invite.id}
                icon="ticket"
                title={invite.code ?? `Creada el ${new Date(invite.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}`}
                subtitle={`${invite.uses}${invite.maxUses ? ` de ${invite.maxUses}` : ""} usos · hasta el ${new Date(invite.expiresAt).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`}
                right={<IconButton icon="trash" size="sm" label="Anular esta invitación" color={theme.danger} onPress={() => void remove(invite.id)} />}
              />
            ))}
          </View>
        )
      )}
    </>
  );
}

export function RedeemSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { demo } = useSocialStatus(), { update, sync } = useSocialActions(), ownerId = useOwnerId(), router = useRouter();
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const enter = (spaceId: string) => {
    setCode("");
    onClose();
    celebrate();
    router.push(routes.space(spaceId));
  };
  const redeem = async () => {
    setBusy(true);
    setError("");
    if (demo) {
      const result = await update((s) => {
        const next = redeemInvite(s, code, new Date().toISOString());
        if (!next.ok) throw next.error;
        return next.value;
      });
      setBusy(false);
      if (!result.ok) return setError(result.error.message);
      const invite = result.value.invites?.find((item) => item.code === code.trim().toUpperCase());
      if (invite) enter(invite.spaceId);
      return;
    }
    const result = await redeemSpaceCode(ownerId, code);
    if (result.ok) await sync();
    setBusy(false);
    if (result.ok) enter(result.value);
    else setError(result.error.message);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Entrar con código"
      subtitle="Pega el código que te han enviado"
      footer={<Button full icon="login" loading={busy} disabled={!code.trim()} onPress={() => void redeem()}>Entrar</Button>}
    >
      <Field label="Código" icon="key" value={code} error={error} maxLength={80} autoCapitalize="none" autoCorrect={false} onChangeText={(text) => { setCode(text); setError(""); }} onSubmitEditing={() => code.trim() && void redeem()} />
    </Sheet>
  );
}
