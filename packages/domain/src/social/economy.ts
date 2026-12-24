import { canReadConversation } from "./conversations";
import {
  err,
  ok,
  ValidationFailure,
  type Failure,
  type Result,
} from "@nhur/core";
import type {
  EconomyState,
  EconomyTransaction,
  SocialState,
  SocialEntry,
} from "./model";
import { canAccessChannel, canReadEntry } from "./publishing";
import { canTrade } from "../safety/age";

/** Minors neither buy nor receive money, not even the test one. */
const tradeClosed = err(new ValidationFailure("Las compras y los apoyos se abren a los 18 años."));
export const storeCatalog = [
  { id: "bubble-halloween", price: 55, kind: "bubble" },
  { id: "bubble-christmas", price: 55, kind: "bubble" },
  { id: "bubble-beach", price: 45, kind: "bubble" },
  { id: "bubble-winter", price: 45, kind: "bubble" },
  { id: "bubble-terminal", price: 65, kind: "bubble" },
  { id: "bubble-medieval", price: 65, kind: "bubble" },
  { id: "emotes-seasons", price: 35, kind: "emotes" },
  { id: "bubble-orbit", price: 40, kind: "bubble" },
  { id: "bubble-glass", price: 60, kind: "bubble" },
  { id: "bubble-ember", price: 50, kind: "bubble" },
  { id: "emotes-night", price: 30, kind: "emotes" },
  { id: "emotes-gestures", price: 30, kind: "emotes" },
  { id: "template-character", price: 35, kind: "template" },
  { id: "template-journal", price: 25, kind: "template" },
] as const;
export const defaultEconomy = (): EconomyState => ({
  plan: "free",
  owned: [],
  unlockedEntries: [],
  rewardReceipts: [],
  transactions: [],
});
export function lxUnits(state: SocialState) {
  const gifts = (state.supportLedger ?? []).reduce(
    (sum, t) =>
      sum +
      (t.toId === state.ownerId
        ? Math.round((t.amount - (t.fee ?? 0)) * 100)
        : 0) -
      (t.fromId === state.ownerId ? t.amount * 100 : 0),
    0,
  );
  return (
    10000 +
    gifts +
    (state.economy?.transactions ?? []).reduce(
      (sum, t) => sum + t.deltaUnits,
      0,
    )
  );
}
export function lxBalance(state: SocialState) {
  return lxUnits(state) / 100;
}
export function entryUnlocked(state: SocialState, entry: SocialEntry) {
  return (
    !entry.unlockPrice ||
    entry.authorId === state.ownerId ||
    !!state.economy?.unlockedEntries.includes(entry.id)
  );
}
/** The same for everyone: a plan pays for looks, never for earning more. Movements already saved keep their amounts. */
export const economyRules = { publish: 5, view: 1, feePercent: 10 } as const;
export const platformFeeUnits = (units: number) =>
  Math.round((units * economyRules.feePercent) / 100);
export function economyChange(
  state: SocialState,
  transaction: EconomyTransaction,
  patch: Partial<EconomyState> = {},
): Result<SocialState, Failure> {
  const economy = state.economy ?? defaultEconomy();
  if (economy.transactions.some((t) => t.id === transaction.id))
    return err(new ValidationFailure("Esta operación ya está registrada."));
  if (
    ![transaction.units, transaction.deltaUnits, transaction.feeUnits].every(
      Number.isSafeInteger,
    ) ||
    transaction.units < 0 ||
    transaction.feeUnits < 0 ||
    lxUnits(state) + transaction.deltaUnits < 0
  )
    return err(
      new ValidationFailure("Saldo LX insuficiente o importe no válido."),
    );
  return ok({
    ...state,
    economy: {
      ...economy,
      ...patch,
      transactions: [...economy.transactions, transaction],
    },
  });
}
export function buyItem(
  state: SocialState,
  itemId: string,
  id: string,
  now: string,
) {
  if (!canTrade(state)) return tradeClosed;
  const item = storeCatalog.find((p) => p.id === itemId),
    economy = state.economy ?? defaultEconomy();
  if (!item)
    return err(new ValidationFailure("Este artículo no está disponible."));
  if (economy.owned.includes(itemId))
    return err(new ValidationFailure("Este artículo ya está en tu colección."));
  return economyChange(
    state,
    {
      id,
      type: "purchase",
      units: item.price * 100,
      deltaUnits: -item.price * 100,
      feeUnits: 0,
      label: itemId,
      createdAt: now,
      itemId,
    },
    { owned: [...economy.owned, itemId] },
  );
}
export function unlockEntry(
  state: SocialState,
  entryId: string,
  id: string,
  now: string,
) {
  if (!canTrade(state)) return tradeClosed;
  const entry = state.entries.find((e) => e.id === entryId),
    economy = state.economy ?? defaultEconomy();
  if (!entry || !canReadEntry(state, entry) || !entry.unlockPrice)
    return err(
      new ValidationFailure(
        "Esta Entrada no está disponible para desbloquear.",
      ),
    );
  if (entryUnlocked(state, entry)) return ok(state);
  const units = entry.unlockPrice * 100;
  if (!Number.isSafeInteger(units) || units <= 0)
    return err(new ValidationFailure("Precio LX no válido."));
  return economyChange(
    state,
    {
      id,
      type: "unlock",
      units,
      deltaUnits: -units,
      feeUnits: platformFeeUnits(units),
      label: entry.title,
      createdAt: now,
      itemId: entryId,
    },
    { unlockedEntries: [...economy.unlockedEntries, entryId] },
  );
}
export function rewardEntry(
  state: SocialState,
  entryId: string,
  kind: "publish" | "view",
  visitorId: string,
  now: string,
): Result<SocialState, Failure> {
  const entry = state.entries.find((e) => e.id === entryId),
    economy = state.economy ?? defaultEconomy();
  if (
    !entry ||
    entry.authorId !== state.ownerId ||
    (kind === "view" && visitorId === state.ownerId)
  )
    return err(new ValidationFailure("Esta visita no genera LX."));
  const receipt =
    kind + ":" + entryId + (kind === "view" ? ":" + visitorId : "");
  if (economy.rewardReceipts.includes(receipt)) return ok(state);
  const amount = economyRules[kind];
  return economyChange(
    state,
    {
      id: receipt,
      type: "reward",
      units: amount * 100,
      deltaUnits: amount * 100,
      feeUnits: 0,
      label:
        kind === "publish"
          ? "Publicación: " + entry.title
          : "Visita de prueba: " + entry.title,
      createdAt: now,
    },
    { rewardReceipts: [...economy.rewardReceipts, receipt] },
  );
}
export function chargeChannelImage(
  state: SocialState,
  channelId: string,
  messageId: string,
  now: string,
  quantity = 1,
) {
  const channel = state.channels.find(
      (c) =>
        c.id ===
        (state.conversations?.find((v) => v.id === channelId)?.channelId ??
          channelId),
    ),
    cost = channel?.imageCost ?? 0;
  if (!cost) return ok(state);
  const receipt = "image:" + messageId;
  if (state.economy?.transactions.some((t) => t.id === receipt))
    return ok(state);
  const units = cost * 100 * quantity;
  return economyChange(state, {
    id: receipt,
    type: "media",
    units,
    deltaUnits: -units,
    feeUnits: platformFeeUnits(units),
    label: "Imagen en " + channel!.name,
    createdAt: now,
  });
}

export function supportEntry(
  state: SocialState,
  entryId: string,
  amount: number,
  id: string,
  now: string,
): Result<SocialState, Failure> {
  if (!canTrade(state)) return tradeClosed;
  const fail = (message: string) => err(new ValidationFailure(message));
  const entry = state.entries.find((e) => e.id === entryId);
  const existing = state.supportLedger?.find((t) => t.id === id);
  if (existing)
    return existing.entryId === entryId &&
      existing.amount === amount &&
      existing.fromId === state.ownerId
      ? ok(state)
      : fail("Esta operación ya se utilizó.");
  if (!entry || !canReadEntry(state, entry))
    return fail("Esta Entrada no está disponible.");
  if (entry.authorId === state.ownerId)
    return fail("No puedes enviarte LX a ti mismo.");
  if (![5, 10, 25].includes(amount) || amount > lxBalance(state))
    return fail("Elige una cantidad disponible en tu saldo de demostración.");
  return ok({
    ...state,
    supportLedger: [
      ...(state.supportLedger ?? []),
      {
        id,
        entryId,
        fromId: state.ownerId,
        toId: entry.authorId,
        amount,
        fee: platformFeeUnits(amount * 100) / 100,
        createdAt: now,
      },
    ],
  });
}

export function blockUnlocked(
  state: SocialState,
  entryId: string,
  blockId: string,
) {
  const entry = state.entries.find((e) => e.id === entryId);
  return (
    entry?.authorId === state.ownerId ||
    !!state.economy?.unlockedBlocks?.includes(entryId + ":" + blockId)
  );
}
export function unlockBlock(
  state: SocialState,
  entryId: string,
  blockId: string,
  id: string,
  now: string,
): Result<SocialState, Failure> {
  if (!canTrade(state)) return tradeClosed;
  const entry = state.entries.find((e) => e.id === entryId),
    economy = state.economy ?? defaultEconomy();
  if (!entry || !canReadEntry(state, entry) || !entryUnlocked(state, entry))
    return err(
      new ValidationFailure("Primero necesitas acceso a esta Entrada."),
    );
  if (blockUnlocked(state, entryId, blockId)) return ok(state);
  let target: { props: { price?: unknown; title?: unknown } } | undefined;
  try {
    const source = JSON.parse(entry.body.slice("[nhur:document:v1]\n".length));
    let budget = 200;
    const walk = (nodes: unknown[], depth: number) => {
      if (depth > 8) return;
      for (const n of nodes) {
        if (--budget < 0 || typeof n !== "object" || !n) return;
        const b = n as {
          id?: unknown;
          type?: unknown;
          props?: unknown;
          children?: unknown;
        };
        if (
          b.id === blockId &&
          b.type === "locked" &&
          typeof b.props === "object" &&
          b.props
        )
          target = b as { props: { price?: unknown; title?: unknown } };
        if (Array.isArray(b.children)) walk(b.children, depth + 1);
      }
    };
    if (Array.isArray(source) && entry.body.startsWith("[nhur:document:v1]\n"))
      walk(source, 0);
  } catch {
    /* An invalid document cannot collect a payment. */
  }
  const price = Number(target?.props.price);
  if (!Number.isSafeInteger(price) || price <= 0 || price > 100000)
    return err(
      new ValidationFailure("Este bloque no está disponible para desbloquear."),
    );
  const units = price * 100,
    key = entryId + ":" + blockId;
  return economyChange(
    state,
    {
      id,
      type: "unlock",
      units,
      deltaUnits: -units,
      feeUnits: platformFeeUnits(units),
      label: String(target!.props.title ?? "Contenido extra").slice(0, 160),
      itemId: key,
      createdAt: now,
    },
    { unlockedBlocks: [...(economy.unlockedBlocks ?? []), key] },
  );
}
export function unlockMessage(
  state: SocialState,
  messageId: string,
  id: string,
  now: string,
): Result<SocialState, Failure> {
  if (!canTrade(state)) return tradeClosed;
  const message = state.messages.find((m) => m.id === messageId),
    economy = state.economy ?? defaultEconomy();
  if (
    !message ||
    !message.unlockPrice ||
    message.deletedAt ||
    (message.expiresAt && Date.parse(message.expiresAt) <= Date.parse(now))
  )
    return err(new ValidationFailure("Este mensaje no se puede desbloquear."));
  if (
    message.authorId === state.ownerId ||
    economy.unlockedMessages?.includes(messageId)
  )
    return ok(state);
  const channel = state.channels.find((c) => c.id === message.channelId);
  if (
    channel &&
    (!state.memberships.includes(channel.spaceId) ||
      !canAccessChannel(state, channel))
  )
    return err(new ValidationFailure("No tienes acceso a este Canal."));
  if (!canReadConversation(state, message.channelId))
    return err(new ValidationFailure("Conversación no disponible."));
  const units = message.unlockPrice * 100;
  return economyChange(
    state,
    {
      id,
      type: "unlock",
      units,
      deltaUnits: -units,
      feeUnits: platformFeeUnits(units),
      label: "Mensaje de " + message.authorName,
      itemId: messageId,
      createdAt: now,
    },
    { unlockedMessages: [...(economy.unlockedMessages ?? []), messageId] },
  );
}
