import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import { auras, avatarFrames, buyItem, lxBalance, nameStyles, storeCatalog, type SocialState } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { auraLabels, DressedAvatar, frameLabels, nameLabels } from "@/features/profile/look";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, celebrate, FooterBar, Glass, GlowEdge, Icon, MemberName, PageTabs, Press, Reveal, Screen, ScreenHeader, T, toast, useTheme, useWide, type IconName } from "@/ui";
import { emotePacks, productDetails, templateBodies, type ProductId } from "./catalog";
import { BalancePill, Coin } from "./coin";
import { BubblePreview, dressed, MessagePreview, pieceLight, ProfilePreview, type Model } from "./pieces";
import { planInfo } from "./plans";
import { useWardrobe, type Access, type LookPiece } from "./wardrobe";

type Goods = { kind: "emotes" | "template"; id: Exclude<ProductId, `bubble-${string}`> };
type Piece = LookPiece | Goods;
type Tab = Piece["kind"];
const tabs: { value: Tab; label: string; icon: IconName; about: string }[] = [
  { value: "bubble", label: "Burbujas", icon: "chat", about: "Cambia tus mensajes en Canales y chats." },
  { value: "name", label: "Nombre", icon: "type", about: "Cambia tu nombre allí donde aparezca." },
  { value: "frame", label: "Marcos", icon: "user", about: "Rodea tu foto en conversaciones, listas y perfil." },
  { value: "aura", label: "Auras", icon: "sparkles", about: "Llena de luz tu perfil y tus Entradas." },
  { value: "emotes", label: "Stickers", icon: "sticker", about: "Se añaden a los emojis del chat." },
  { value: "template", label: "Plantillas", icon: "template", about: "Te esperan en la Biblioteca para escribir." },
];
const isProduct = (kind: Tab) => kind === "bubble" || kind === "emotes" || kind === "template";
const shelves: Record<Tab, Piece[]> = {
  bubble: storeCatalog.filter((item) => item.kind === "bubble").map(({ id }) => ({ kind: "bubble", id })),
  name: nameStyles.map((id) => ({ kind: "name", id })),
  frame: avatarFrames.map((id) => ({ kind: "frame", id })),
  aura: auras.map((id) => ({ kind: "aura", id })),
  emotes: storeCatalog.filter((item) => item.kind === "emotes").map(({ id }) => ({ kind: "emotes", id })),
  template: storeCatalog.filter((item) => item.kind === "template").map(({ id }) => ({ kind: "template", id })),
};
const auraIcons: Record<(typeof auras)[number], IconName> = { none: "minus", halo: "sun", sparks: "sparkles", bubbles: "circle", snow: "snow", petals: "leaf", storm: "bolt" };
const isGoods = (piece: Piece): piece is Goods => piece.kind === "emotes" || piece.kind === "template";
const nameOf = (piece: Piece) =>
  piece.kind === "name" ? nameLabels[piece.id] : piece.kind === "frame" ? frameLabels[piece.id] : piece.kind === "aura" ? auraLabels[piece.id] : productDetails[piece.id as ProductId].name;

const unlock = (itemId: string) => (state: SocialState): SocialState => {
  const now = new Date().toISOString();
  const result = buyItem(state, itemId, randomUUID(), now);
  if (!result.ok) throw result.error;
  if (!(itemId in templateBodies)) return result.value;
  const body = templateBodies[itemId as keyof typeof templateBodies];
  return { ...result.value, templates: [...(state.templates ?? []), { id: randomUUID(), title: productDetails[itemId as ProductId].name, body, art: null, updatedAt: now }] };
};

/** What can be done with a piece today. Stickers and templates are bought and that is all. */
function useAccess() {
  const { access } = useWardrobe();
  const owned = useSocialSelector((s) => s.economy?.owned);
  return (piece: Piece): Access => {
    if (!isGoods(piece)) return access(piece);
    return owned?.includes(piece.id) ? { state: "ready" } : { state: "price", price: storeCatalog.find((item) => item.id === piece.id)!.price };
  };
}

export function StoreScreen() {
  const wide = useWide();
  const { member, worn } = useWardrobe(), access = useAccess();
  const [tab, setTab] = useState<Tab>("bubble"), [tried, setTried] = useState<Piece | null>(null);
  const model = dressed(member, member.plan, tried && !isGoods(tried) ? { ...worn, [tried.kind]: tried.id } : worn);
  const sticker = tried?.kind === "emotes" ? emotePacks[tried.id as keyof typeof emotePacks].slice(0, 3).join(" ") : undefined;
  const { about } = tabs.find((item) => item.value === tab)!;
  const cell = { flexGrow: 1, flexBasis: 150, maxWidth: wide ? 240 : undefined } as const;
  return (
    <Screen
      title="Tienda"
      maxWidth={1080}
      header={<ScreenHeader title="Tienda" fallback="/profile" right={<BalancePill />} />}
      sticky={
        <PageTabs
          label="Qué quieres cambiar"
          options={tabs}
          value={tab}
          onChange={(next) => {
            setTab(next);
            setTried(null);
          }}
        />
      }
      footer={tried && <FittingBar key={`${tried.kind}:${tried.id}`} piece={tried} model={model} onDone={() => setTried(null)} />}
    >
      <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "flex-start" : "stretch", gap: 20 }}>
        <View style={[{ gap: 12 }, wide && { width: 380 }]}>
          {tab === "bubble" || tab === "emotes" ? <MessagePreview model={model}>{sticker}</MessagePreview> : tab !== "template" && <ProfilePreview model={model} />}
          <T variant="callout" tone="muted">{about}</T>
        </View>
        <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 12 }, wide && { flex: 1 }]}>
          {shelves[tab].map((piece, index) => (
            <Reveal key={`${piece.kind}:${piece.id}`} index={index} style={cell}>
              <PieceTile piece={piece} model={model} access={access(piece)} tried={tried?.kind === piece.kind && tried.id === piece.id} onPress={() => setTried(piece)} />
            </Reveal>
          ))}
        </View>
      </View>
      {isProduct(tab) && <T variant="caption" tone="muted" align="center">Los LX son de demostración: no son dinero real.</T>}
    </Screen>
  );
}

function Art({ piece, model }: { piece: Piece; model: Model }) {
  const theme = useTheme();
  if (piece.kind === "name") return <MemberName name={model.name} look={piece.id} variant="heading" />;
  if (piece.kind === "frame") return <DressedAvatar member={model} size={62} frame={piece.id} />;
  if (piece.kind === "aura") return <Icon name={auraIcons[piece.id]} size={34} color={theme.accentInk} />;
  if (piece.kind === "bubble") return <BubblePreview skinId={piece.id} mine={false}>¡Hola!</BubblePreview>;
  const detail = productDetails[piece.id];
  if (piece.kind === "emotes")
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, maxWidth: 126 }}>
        {emotePacks[piece.id as keyof typeof emotePacks].map((emote) => (
          <T key={emote} style={{ fontSize: 26, lineHeight: 34, width: 36, textAlign: "center" }}>{emote}</T>
        ))}
      </View>
    );
  return (
    <View style={{ width: 108, gap: 7, padding: 12, borderRadius: 14, backgroundColor: detail.background, borderWidth: 1, borderColor: detail.color }}>
      {[0.9, 0.55, 0.75, 0.4].map((width, index) => (
        <View key={width} style={{ height: index ? 6 : 12, width: `${width * 100}%`, borderRadius: 4, backgroundColor: withAlpha(detail.color, index ? 0.5 : 0.95) }} />
      ))}
    </View>
  );
}

function PieceTile({ piece, model, access, tried, onPress }: { piece: Piece; model: Model; access: Access; tried: boolean; onPress: () => void }) {
  const theme = useTheme(), name = nameOf(piece);
  const status = access.state === "worn" ? "Puesto" : access.state === "plan" ? `Con ${planInfo[access.plan].name}` : access.state === "price" ? `${access.price} LX` : "Es tuyo";
  const color = isProduct(piece.kind) ? productDetails[piece.id as ProductId].color : theme.accent;
  return (
    <Press label={`${name}. ${status}`} hint="Te lo pruebas" selected={tried} haptic="select" onPress={onPress} pressScale={0.97}>
      <Glass solid style={{ overflow: "hidden" }}>
        <View aria-hidden style={[{ height: 124, alignItems: "center", justifyContent: "center", padding: 12 }, pieceLight(color, 0.6)]}>
          <Art piece={piece} model={model} />
        </View>
        <View style={{ padding: 12, gap: 3 }}>
          <T variant="label" weight="semibold" numberOfLines={1}>{name}</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {access.state === "price" ? <Coin size={16} /> : <Icon name={access.state === "plan" ? "lock" : access.state === "worn" ? "circleCheck" : "check"} size={14} color={access.state === "worn" ? theme.success : theme.inkMuted} />}
            <T variant="caption" weight="medium" tone={access.state === "worn" ? "success" : "muted"} numberOfLines={1}>{status}</T>
          </View>
        </View>
        {tried && <GlowEdge radius={theme.radius.lg} width={2} />}
      </Glass>
    </Press>
  );
}

/** Mirror that follows the person down the page, with the one action that the piece allows. */
function FittingBar({ piece, model, onDone }: { piece: Piece; model: Model; onDone: () => void }) {
  const router = useRouter(), { demo } = useSocialStatus(), { update } = useSocialActions();
  const { wear } = useWardrobe(), access = useAccess()(piece);
  const balance = useSocialSelector(lxBalance);
  const [busy, setBusy] = useState(false);
  const name = nameOf(piece), chats = piece.kind === "bubble" || piece.kind === "emotes";

  async function put(id: string | undefined) {
    if (isGoods(piece) || !(await wear(piece.kind, id))) return;
    if (id) toast.success(`Llevas ${name}. Ya te ven así.`, { label: "Verlo", run: () => router.push(chats ? "/chats" : "/profile") });
    else toast.info("Vuelves a tu estilo sencillo.");
    onDone();
  }
  async function buy() {
    const result = await update(unlock(piece.id));
    if (!result.ok) return toast.error(result.error.message);
    celebrate();
    if (!isGoods(piece)) return put(piece.id);
    toast.success(`${name} ya es tuyo.`);
  }
  const run = (task: () => Promise<unknown>) => () => {
    setBusy(true);
    void task().finally(() => setBusy(false));
  };
  const plain = piece.id === "none" || piece.id === "plain";
  const button = (label: string, icon: IconName | undefined, onPress: () => void, { quiet = false, disabled = false } = {}) => (
    <Button icon={icon} variant={quiet ? "glass" : "primary"} loading={busy} disabled={disabled} onPress={onPress}>{label}</Button>
  );
  let action = null;
  if (access.state === "worn") action = !plain && button("Quitar", "close", run(() => put(undefined)), { quiet: true });
  else if (access.state === "plan") action = button(`Ver ${planInfo[access.plan].name}`, "sparkles", () => router.push({ pathname: "/glow", params: { plan: access.plan } }));
  else if (access.state === "price")
    action = balance < access.price
      ? button(`Faltan ${(access.price - balance).toLocaleString("es-ES")} LX`, "coins", () => router.push("/wallet"), { quiet: true })
      : button(`${access.price} LX`, "gem", run(buy), { disabled: !demo });
  else if (piece.kind === "template") action = button("Abrir", "books", () => router.push("/library?tab=templates"));
  else if (piece.kind === "emotes") action = button("Ir al chat", "chat", () => router.push("/chats"));
  else action = button("Usar", "check", run(() => put(piece.id)));
  return (
    <FooterBar>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52 }}>
        {!isGoods(piece) && <DressedAvatar member={model} size={42} frame={model.cosmetics?.frame ?? "none"} />}
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          {isGoods(piece) ? <T variant="label" weight="semibold" numberOfLines={1}>{name}</T> : <MemberName name={model.name} look={model.cosmetics?.name} />}
          <T variant="caption" tone="muted" numberOfLines={1}>{!demo && access.state === "price" ? "Solo en la demostración" : isGoods(piece) ? productDetails[piece.id].description : access.state === "worn" ? `Llevas ${name}` : `Te pruebas ${name}`}</T>
        </View>
        {action}
      </View>
    </FooterBar>
  );
}
