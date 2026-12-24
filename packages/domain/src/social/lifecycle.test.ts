import {
  emptySocialState,
  mergeSnapshot,
  queueMutation,
  type SocialState,
  type SocialMessage,
  type BotConfiguration,
} from "./model";
import { changeConversationFolders, type ConversationKey } from "./conversation-folders";
import {
  changeMessage,
  expireMessages,
  markMessagesRead,
  reactToMessage,
  revealMessage,
  socialMessagePreview,
} from "./message-lifecycle";
import {
  canReadConversation,
  createConversation,
  saveBotConfiguration,
} from "./conversations";
import {
  activeModeration,
  hasSpacePermission,
  moderateMember,
  moderateMessage,
  saveSpaceConfiguration,
} from "./roles";
import { canEditEntry, updateCollaborativeEntry } from "./collaboration";
import {
  defaultEconomy,
  lxBalance,
  unlockBlock,
  unlockMessage,
} from "./economy";
import { isSocialState } from "./validation";
const now = "2026-10-21T12:00:00Z",
  later = "2026-10-21T13:00:00Z";
const message: SocialMessage = {
  id: "m",
  channelId: "c",
  authorId: "bob",
  authorName: "Bob",
  body: "Secreto",
  createdAt: now,
  maxViews: 2,
};

test("keeps personal conversation folders account-local across a remote refresh", () => {
  const account = emptySocialState("alice");
  const id = "dbcb7616-1762-4f32-ab5a-dad99688b944";
  const members = new Set<ConversationKey>(["channel:test", "dm:test"]);
  const created = changeConversationFolders(account, { kind: "create", id, name: "  Proyectos  ", members });
  if (!created.ok) throw created.error;
  expect(created.value.conversationFolders).toEqual([{ id, name: "Proyectos", members: [...members] }]);
  expect(isSocialState(created.value, "alice")).toBe(true);
  expect(isSocialState(created.value, "other")).toBe(false);
  expect(mergeSnapshot(created.value, account, now).conversationFolders).toEqual(created.value.conversationFolders);

  const added = changeConversationFolders(created.value, { kind: "add", id, members });
  if (!added.ok) throw added.error;
  expect(added.value.conversationFolders).toEqual(created.value.conversationFolders);
  expect(changeConversationFolders(added.value, { kind: "create", id, name: "proyectos", members }).ok).toBe(false);

  const removed = changeConversationFolders(added.value, { kind: "remove", id, members: new Set(["channel:test"]) });
  if (!removed.ok) throw removed.error;
  expect(removed.value.conversationFolders?.[0].members).toEqual(["dm:test"]);
  expect(removed.value.outbox).toEqual(account.outbox);
});

function state(): SocialState {
  return {
    ...emptySocialState("alice"),
    economy: defaultEconomy(),
    memberships: ["s"],
    spaces: [
      {
        id: "s",
        ownerId: "alice",
        name: "Arte",
        description: "",
        category: "Arte",
        accent: "cyan",
        art: "pixel",
        visibility: "public",
        rules: [],
        presentation: {
          icon: "◈",
          layout: "list",
          welcome: "",
          slowMode: 0,
          allowLinks: true,
          requireReview: false,
          roles: [],
        },
      },
    ],
    channels: [{ id: "c", spaceId: "s", name: "Canal", description: "" }],
    messages: [message],
    entries: [
      {
        id: "e",
        spaceId: "s",
        channelId: null,
        authorId: "bob",
        authorName: "Bob",
        title: "Guía",
        body: "Contenido",
        art: null,
        createdAt: now,
        audience: "space",
        revision: 1,
        collaborators: [{ userId: "alice", name: "Alice", role: "editor" }],
      },
    ],
  };
}
it("consumes exactly the configured openings, keeps previews private and persists the counters", () => {
  let s = state();
  for (let i = 0; i < 2; i++) {
    const r = revealMessage(s, "m", now);
    if (!r.ok) throw r.error;
    s = r.value;
  }
  expect(revealMessage(s, "m", now).ok).toBe(false);
  expect(socialMessagePreview(s, s.messages[0])).toBe("Contenido para revelar");
  expect(isSocialState(s, "alice")).toBe(true);
  expect(message.revealedBy).toBeUndefined();
});
it("preserves edit timestamps, restores deletion and irreversibly clears expired payloads locally", () => {
  const s = state();
  s.messages = [
    { ...message, authorId: "alice", maxViews: 0, expiresAt: later },
  ];
  const edited = changeMessage(s, "m", { type: "edit", body: "Revisado" }, now);
  if (!edited.ok) throw edited.error;
  expect(edited.value.messages[0].editedAt).toBe(now);
  const deleted = changeMessage(edited.value, "m", { type: "delete" }, now);
  if (!deleted.ok) throw deleted.error;
  expect(deleted.value.messages[0].body).toBe("");
  expect(changeMessage(deleted.value, "m", { type: "restore" }, now).ok).toBe(
    true,
  );
  const expired = expireMessages(deleted.value, Date.parse(later));
  expect(expired.messages[0].deletedBody).toBeUndefined();
  expect(changeMessage(expired, "m", { type: "restore" }, later).ok).toBe(
    false,
  );
});
it("respects receipt privacy and never generates receipts for another account", () => {
  const s = state();
  s.messages[0] = { ...message, maxViews: 0 };
  const read = markMessagesRead(s, ["m"], now, true);
  expect(read.messages[0].readBy).toEqual([{ userId: "alice", readAt: now }]);
  expect(
    markMessagesRead(read, ["m"], later, true).messages[0].readBy,
  ).toHaveLength(1);
  s.privacy = {
    status: "invisible",
    presence: "nobody",
    receipts: "private",
    directMessages: "invite",
    sounds: false,
    soundVolume: 0.5,
  };
  expect(
    markMessagesRead(s, ["m"], now, false).messages[0].readBy,
  ).toBeUndefined();
  expect(reactToMessage(s, "m", "🔥").ok).toBe(true);
  s.privacy.receipts = "none";
  expect(markMessagesRead(s, ["m"], now, true)).toBe(s);
});
it("keeps private conversations private and refuses cross-space channel assignments", () => {
  const s = state(),
    conversation = {
      id: "chat",
      ownerId: "alice",
      name: "Equipo",
      description: "",
      kind: "text" as const,
      access: "private" as const,
      spaceId: "s",
      channelId: "c",
      participantIds: ["alice"],
    };
  const created = createConversation(s, conversation);
  if (!created.ok) throw created.error;
  expect(
    canReadConversation({ ...created.value, ownerId: "bob" }, "chat"),
  ).toBe(false);
  expect(createConversation(s, { ...conversation, spaceId: null }).ok).toBe(
    false,
  );
  expect(
    queueMutation(
      created.value,
      {
        type: "message",
        message: {
          ...message,
          channelId: "chat",
          authorId: "alice",
          maxViews: 0,
        },
      },
      "op",
      false,
    ).ok,
  ).toBe(false);
});
it("enforces moderation hierarchy, permission grants and reasoned removal", () => {
  const s = state();
  expect(
    moderateMember(s, {
      id: "ban",
      spaceId: "s",
      targetId: "bob",
      actorId: "alice",
      kind: "ban",
      reason: "Spam",
      createdAt: now,
      expiresAt: later,
    }).ok,
  ).toBe(true);
  expect(
    moderateMember(s, {
      id: "ban",
      spaceId: "s",
      targetId: "alice",
      actorId: "alice",
      kind: "ban",
      reason: "",
      createdAt: now,
      expiresAt: null,
    }).ok,
  ).toBe(false);
  const removed = moderateMessage(s, "m", "Contenido fuera de las normas", now);
  expect(removed.ok && removed.value.messages[0].body).toBe("");
  s.spaces[0].presentation!.roles = [
    {
      id: "high",
      rank: 700,
      name: "Alto",
      color: "rose",
      memberIds: ["carol"],
    },
    {
      id: "low",
      rank: 100,
      name: "Gestor",
      color: "mint",
      memberIds: ["bob"],
      permissions: ["manage_roles"],
    },
  ];
  s.ownerId = "bob";
  const draft = {
    ...s.spaces[0],
    presentation: {
      ...s.spaces[0].presentation!,
      roles: s.spaces[0].presentation!.roles.filter((r) => r.id !== "high"),
    },
  };
  expect(saveSpaceConfiguration(s, draft).ok).toBe(false);
  expect(hasSpacePermission(s, s.spaces[0], "ban_members")).toBe(false);
  draft.presentation.roles = [
    ...s.spaces[0].presentation!.roles,
    {
      id: "new",
      rank: 50,
      name: "Extra",
      color: "cyan",
      memberIds: ["bob"],
      permissions: ["ban_members"],
    },
  ];
  expect(saveSpaceConfiguration(s, draft).ok).toBe(false);
  expect(
    activeModeration(
      {
        ...s,
        moderationActions: [
          {
            id: "x",
            spaceId: "s",
            targetId: "bob",
            actorId: "alice",
            kind: "mute",
            reason: "Motivo",
            createdAt: now,
            expiresAt: later,
          },
        ],
      },
      "s",
      "bob",
      Date.parse(later),
    ),
  ).toHaveLength(0);
});
it("allows content edits by collaborators while preserving authorship and rejecting stale revisions", () => {
  const s = state(),
    entry = s.entries[0],
    draft = {
      ...entry,
      id: "draft",
      editingEntryId: "e",
      sourceRevision: 1,
      updatedAt: now,
      title: "Revisado",
      unlockPrice: 100,
      audience: "global" as const,
    };
  expect(canEditEntry(s, entry)).toBe(true);
  const r = updateCollaborativeEntry(s, draft, now);
  if (!r.ok) throw r.error;
  expect(r.value.entries[0]).toMatchObject({
    authorId: "bob",
    audience: "space",
    title: "Revisado",
    revision: 2,
  });
  expect(r.value.entries[0].unlockPrice).toBeUndefined();
  expect(updateCollaborativeEntry(r.value, draft, later).ok).toBe(false);
  s.entries[0].collaborators![0].role = "reviewer";
  expect(canEditEntry(s, s.entries[0])).toBe(false);
});
it("charges canonical block and message prices only once and preserves access checks", () => {
  const s = state();
  s.entries[0].body =
    "[nhur:document:v1]\n" +
    JSON.stringify([
      {
        id: "locked",
        type: "locked",
        props: { title: "Archivo", price: 10 },
        children: [
          {
            id: "text",
            type: "text",
            props: { content: "Extra" },
            children: [],
          },
        ],
      },
    ]);
  const r = unlockBlock(s, "e", "locked", "pay", now);
  if (!r.ok) throw r.error;
  expect(lxBalance(r.value)).toBe(90);
  expect(unlockBlock(r.value, "e", "locked", "pay-again", now).ok).toBe(true);
  expect(
    unlockBlock({ ...s, memberships: [] }, "e", "locked", "bad", now).ok,
  ).toBe(false);
  s.messages = [{ ...message, unlockPrice: 10 }];
  const paid = unlockMessage(s, "m", "message-pay", now);
  expect(paid.ok && lxBalance(paid.value)).toBe(90);
});
it("reserves bots for the configured maintainer and excludes any active service or secret", () => {
  const s = state(),
    bot: BotConfiguration = {
      id: "bot",
      ownerId: "alice",
      name: "Asistente",
      spaceId: "s",
      systemPrompt: "Revisa y propone",
      provider: "openai",
      model: "configured-model",
      tools: ["draft_entries"],
      enabled: false,
      textEnabled: true,
      voiceEnabled: true,
    };
  expect(saveBotConfiguration(s, bot, "bob").ok).toBe(false);
  const r = saveBotConfiguration(s, bot, "alice");
  if (!r.ok) throw r.error;
  expect(isSocialState(r.value, "alice")).toBe(true);
  expect(JSON.stringify(r.value.bots)).not.toMatch(/apiKey|secret|token/);
  expect(saveBotConfiguration(s, { ...bot, enabled: true }, "alice").ok).toBe(
    false,
  );
});

it("keeps channel messages and receipts private after membership is revoked", () => {
  const joined = state();
  const channelMessage = { ...message, maxViews: undefined };
  const revoked = { ...joined, memberships: [], messages: [channelMessage] };
  expect(canReadConversation(joined, "c")).toBe(true);
  expect(canReadConversation(revoked, "c")).toBe(false);
  expect(socialMessagePreview(revoked, channelMessage)).toBe(
    "Mensaje no disponible",
  );
  expect(revealMessage(revoked, channelMessage.id, now).ok).toBe(false);
  expect(
    markMessagesRead(revoked, [channelMessage.id], now, false).messages[0]
      .readBy,
  ).toBeUndefined();
});
