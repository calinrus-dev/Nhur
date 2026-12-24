import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canReviewWiki } from "../content/wiki";
import { identityLimits } from "../identity/limits";
import type { Block } from "../entities/block";
import type { SpacePatch } from "../social/features";
import type { EntryDraft, SocialState } from "../social/model";
import { spaceLimits } from "../spaces/validation";
import { rehearse } from "./plan";
import type { ArchiveLists, ArchiveManifest, ArchiveWikiPage, TransferPlan, TransferStep } from "./types";

const no = (message: string) => err(new ValidationFailure(message));
/** Entries, and also pages of a wiki, that one import brings. */
export const IMPORT_LIMIT = 2000;
export interface ArchiveContents { manifest: ArchiveManifest; lists: ArchiveLists }
export const importParts = ["channels", "roles", "look", "rules", "wiki", "entries", "masks"] as const;
export type ImportPart = (typeof importParts)[number];
/** Checks of a written page that need the reader of blocks, which lives outside the domain. Null when it cannot be read. */
export interface BodyTools {
  /** Ready to be published. */
  clean: (body: string) => string | null;
  /** For a draft, which can be half done. */
  draft: (body: string) => string | null;
  /** A draft with this line before everything else. */
  credit: (body: string, line: string) => string | null;
}
export interface ImportContext { newId: () => string; now: string; bodies: BodyTools }

/** What a copy has to offer, with how many of each. A Space needs its whole copy to be rebuilt. */
export function importOffer({ manifest, lists }: ArchiveContents) {
  const space = manifest.target === "space" ? lists.spaces.find((item) => item.whole) : undefined;
  return {
    space,
    counts: {
      channels: lists.channels.filter((channel) => !channel.archived).length,
      roles: space?.roles.length ?? 0,
      look: space ? 1 : 0,
      rules: space?.rules.length ?? 0,
      wiki: lists.wikiPages.length,
      entries: lists.entries.length + lists.drafts.length,
      masks: lists.masks.length,
    } satisfies Record<ImportPart, number>,
  };
}

const byMe = (state: SocialState, { madeBy }: ArchiveManifest, row: { by: string }) => row.by === "me" && madeBy.id === state.ownerId;
const day = (at?: string) => (at ? `, ${new Date(at).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}` : "");

/** Every Entry comes in as a private draft. What someone else wrote says so in its first line. */
function draftsOf(state: SocialState, { manifest, lists }: ArchiveContents, spaceId: string | null, { newId, now, bodies }: ImportContext) {
  const drafts: EntryDraft[] = [];
  let unreadable = 0;
  const add = (row: ArchiveLists["entries"][number] | ArchiveLists["drafts"][number], line: string | null) => {
    const body = line ? bodies.credit(row.body, line) : bodies.draft(row.body);
    if (body === null) return void unreadable++;
    const { title, art, format, cover, rating, category, tags } = row;
    drafts.push({ id: newId(), spaceId, channelId: null, title, body, art, format, cover, rating, category, tags, updatedAt: now });
  };
  const places = new Map(lists.spaces.map((space) => [space.id, space.name]));
  for (const entry of lists.entries.slice(0, IMPORT_LIMIT)) {
    const place = entry.spaceId && places.get(entry.spaceId);
    add(entry, byMe(state, manifest, entry) ? null : `Escrito por ${entry.author}${place ? ` en ${place}` : ""}${day(entry.at)}.`);
  }
  for (const draft of lists.drafts.slice(0, IMPORT_LIMIT)) add(draft, madeHere(state, manifest) ? null : `Borrador de ${manifest.madeBy.name}.`);
  return { drafts, unreadable };
}
const madeHere = (state: SocialState, { madeBy }: ArchiveManifest) => madeBy.id === state.ownerId;

/** Categories from the top down, and then the pages. */
function wikiSteps(state: SocialState, { manifest, lists }: ArchiveContents, spaceId: string, reviewer: boolean, { newId, now, bodies }: ImportContext) {
  const steps: TransferStep[] = [], ids = new Map<string, string>();
  let left = lists.wikiCategories.slice(0, 100), unreadable = 0;
  while (left.length) {
    const known = new Set(left.map((category) => category.id));
    // A parent that is not in the copy, or a loop, leaves the category at the top.
    const ready = left.filter((category) => !category.parentId || !known.has(category.parentId));
    const batch = ready.length ? ready : left;
    for (const category of batch) {
      const id = newId(), parentId = (category.parentId && ids.get(category.parentId)) || null;
      ids.set(category.id, id);
      steps.push({ label: `Categoría «${category.name}»`, mutation: { type: "wiki_category_save", category: { ...category, id, spaceId, parentId } } });
    }
    left = left.filter((category) => !batch.includes(category));
  }
  for (const page of lists.wikiPages.slice(0, IMPORT_LIMIT)) {
    const body = bodies.clean(page.body);
    if (body === null) {
      unreadable++;
      continue;
    }
    const own = byMe(state, manifest, page), { title, summary, cover, tags, rating } = page;
    steps.push({
      label: `Página «${title}»`,
      mutation: {
        type: "wiki_page_save",
        page: {
          id: newId(), spaceId, categoryId: (page.categoryId && ids.get(page.categoryId)) || null, title, summary, cover, tags, body,
          infobox: own ? page.infobox : credited(page.infobox, page.author), ...(rating ? { rating } : {}),
          authorId: state.ownerId, authorName: state.profile.name, status: own && reviewer && page.status === "approved" ? "approved" : "draft", createdAt: now, updatedAt: now,
        },
      },
    });
  }
  return { steps, unreadable };
}
const credited = (infobox: ArchiveWikiPage["infobox"], author: string) => [{ label: "Autoría original", value: author || "Sin nombre" }, ...infobox.slice(0, 23)];

export interface SpaceImport { name: string; visibility: "public" | "private"; parts: ReadonlySet<ImportPart> }
/** New Space made from the copy of another one. */
export function planSpaceImport(state: SocialState, contents: ArchiveContents, { name, visibility, parts }: SpaceImport, context: ImportContext): Result<TransferPlan, Failure> {
  const { space } = importOffer(contents), { lists } = contents, { newId, now } = context;
  if (!space) return no("Esta copia no tiene un Entorno entero.");
  const spaceId = newId(), generalId = newId(), steps: TransferStep[] = [], travels: string[] = [], stays: string[] = [];
  const title = name.trim();
  steps.push({
    label: `Crear «${title}»`,
    mutation: {
      type: "create_space", generalChannelId: generalId,
      space: {
        id: spaceId, name: title, description: space.description.trim() || `Copia de ${space.name}.`, category: space.category.trim() || "Otros", art: space.art, visibility,
        rules: parts.has("rules") ? space.rules.filter((rule) => rule.trim()) : [],
      },
    },
  });
  if (parts.has("rules") && space.rules.length) travels.push("Las normas");
  if (parts.has("look")) {
    const { theme, customColor, cover, avatar, icon, tagline, welcome, language, tags, home, levels, maskTemplates, rating, slowMode, requireReview, allowLinks } = space;
    const presentation = Object.fromEntries(Object.entries({
      theme, customColor, cover, avatar, icon, tagline, welcome, language, tags, levels, maskTemplates, rating, slowMode, requireReview, allowLinks,
      home: home?.map((section) => ({ ...section, entryIds: undefined })),
    }).filter(([, value]) => value !== undefined)) as NonNullable<SpacePatch["presentation"]>;
    steps.push({ label: "Aspecto e Inicio", mutation: { type: "space_update", spaceId, patch: { accent: space.accent, presentation } } });
    travels.push("El aspecto y la página de Inicio");
  }
  if (parts.has("roles") && space.roles.length) {
    for (const { members: _members, ...role } of space.roles) steps.push({ label: `Rol «${role.name}»`, mutation: { type: "role_save", spaceId, role: { ...role, id: newId() } } });
    travels.push(many(space.roles.length, "rol, sin nadie dentro", "roles, sin nadie dentro"));
  }
  const channels = lists.channels.filter((channel) => !channel.archived).sort((a, b) => a.position - b.position).slice(0, 100);
  if (parts.has("channels") && channels.length) {
    const groups = new Map<string, string>();
    for (const group of lists.groups.slice(0, 30)) {
      const id = newId();
      groups.set(group.id, id);
      steps.push({ label: `Grupo «${group.name}»`, mutation: { type: "channel_group_save", group: { ...group, id, spaceId } } });
    }
    // Every Space is born with an open Channel for text: the first one alike takes its place.
    const first = channels.find((channel) => channel.kind === "text" && channel.access === "open");
    if (!first) steps.push({ label: "Canal General", mutation: { type: "channel_update", channelId: generalId, patch: { position: channels.length } } });
    channels.forEach(({ id: _id, spaceId: _space, archived: _archived, name: channelName, description, groupId, ...settings }, position) => {
      const id = channels[position] === first ? generalId : newId();
      if (id !== generalId) steps.push({ label: `Canal «${channelName}»`, mutation: { type: "create_channel", channel: { id, spaceId, name: channelName, description } } });
      const patch = Object.fromEntries(Object.entries({ ...settings, name: channelName, description, groupId: (groupId && groups.get(groupId)) || null, position }).filter(([, value]) => value !== undefined));
      steps.push({ label: `Ajustes de «${channelName}»`, mutation: { type: "channel_update", channelId: id, patch } });
    });
    travels.push(many(channels.length, "Canal, vacío", "Canales, vacíos"));
  }
  if (parts.has("wiki")) {
    const wiki = wikiSteps(state, contents, spaceId, true, context);
    steps.push(...wiki.steps);
    if (lists.wikiPages.length) travels.push(`${many(Math.min(IMPORT_LIMIT, lists.wikiPages.length) - wiki.unreadable, "página", "páginas")} de wiki. Las que no son tuyas, como borrador y con su autoría`);
    if (wiki.unreadable) stays.push(damaged(wiki.unreadable));
  }
  if (parts.has("entries")) {
    const { drafts, unreadable } = draftsOf(state, contents, spaceId, context);
    if (drafts.length) {
      steps.push({ label: many(drafts.length, "borrador", "borradores"), drafts });
      travels.push(`${many(drafts.length, "Entrada", "Entradas")} como borradores tuyos, con su autoría`);
    }
    if (unreadable) stays.push(damaged(unreadable));
  }
  stays.push("Los mensajes y los comentarios: se quedan en la copia, para leerlos.", "Las personas: invítalas tú cuando esté listo.");
  return finish(state, { id: newId(), kind: "import", title: `Crear «${title}» desde una copia`, createdAt: now, steps, travels, stays, goTo: { kind: "space", id: spaceId } });
}

/** Characters, Entries and wiki pages for a place that already exists. */
export function planItemsImport(state: SocialState, contents: ArchiveContents, { spaceId, parts }: { spaceId: string | null; parts: ReadonlySet<ImportPart> }, context: ImportContext): Result<TransferPlan, Failure> {
  const { manifest, lists } = contents, { newId, now } = context;
  const space = state.spaces.find((item) => item.id === spaceId);
  if (spaceId && (!space || !state.memberships.includes(spaceId))) return no("Únete al Entorno para llevar cosas allí.");
  const steps: TransferStep[] = [], travels: string[] = [], stays: string[] = [];
  let goTo: TransferPlan["goTo"] = null;
  if (parts.has("masks") && lists.masks.length) {
    if (!space) return no("Elige en qué Entorno vivirán las Máscaras.");
    for (const { by, author, at: _at, archived: _archived, id: _id, ...mask } of lists.masks.slice(0, identityLimits.masksPerSpace)) {
      const own = byMe(state, manifest, { by }), id = newId();
      const sections = own ? mask.sections : [...mask.sections.slice(0, identityLimits.sections - 1), { id: newId(), kind: "text" as const, title: "Autoría original", text: author || "Sin nombre" }];
      steps.push({ label: `Máscara «${mask.name}»`, mutation: { type: "mask_save", mask: { ...mask, id, sections, ownerId: state.ownerId, spaceId: space.id, updatedAt: now } } });
      goTo ??= { kind: "mask", id };
    }
    travels.push(many(Math.min(identityLimits.masksPerSpace, lists.masks.length), "Máscara", "Máscaras"));
    if (lists.masks.length > identityLimits.masksPerSpace) stays.push("Más de 20 Máscaras no caben en un Entorno.");
  }
  if (parts.has("wiki") && lists.wikiPages.length) {
    if (!space) return no("Elige en qué Entorno entrará la wiki.");
    const wiki = wikiSteps(state, contents, space.id, canReviewWiki(state, space.id), context);
    steps.push(...wiki.steps);
    travels.push(`${many(Math.min(IMPORT_LIMIT, lists.wikiPages.length) - wiki.unreadable, "página", "páginas")} de wiki`);
    if (wiki.unreadable) stays.push(damaged(wiki.unreadable));
    goTo = { kind: "wiki", id: space.id };
  }
  if (parts.has("entries")) {
    const { drafts, unreadable } = draftsOf(state, contents, spaceId, context);
    if (drafts.length) {
      steps.push({ label: many(drafts.length, "borrador", "borradores"), drafts });
      travels.push(`${many(drafts.length, "Entrada", "Entradas")} como borradores tuyos`);
    }
    if (unreadable) stays.push(damaged(unreadable));
  }
  if (!steps.length) return no("Elige algo que traer.");
  return finish(state, { id: newId(), kind: "import", title: `Traer «${manifest.title.slice(0, spaceLimits.name)}»`, createdAt: now, steps, travels, stays, goTo });
}

const many = (count: number, one: string, several: string) => `${count.toLocaleString("es-ES")} ${count === 1 ? one : several}`;
const damaged = (count: number) => `${many(count, "página que no se puede leer", "páginas que no se pueden leer")}.`;
function finish(state: SocialState, plan: TransferPlan): Result<TransferPlan, Failure> {
  const rehearsed = rehearse(state, plan.steps);
  if (!rehearsed.ok) return rehearsed;
  const { steps, failed } = rehearsed.value;
  if (!steps.length) return no(failed[0]?.reason ?? "No hay nada que traer.");
  return ok({ ...plan, steps, stays: [...failed.slice(0, 20).map(({ label, reason }) => `${label}: ${reason}`), ...plan.stays] });
}

const DOCUMENT = "[nhur:document:v1]\n";
/**
 * Points the data at the copies of the files kept on this device. `found` goes from the identifier in the archive to the new
 * reference. A picture that did not come is removed: its old address would belong to someone else.
 */
export function relinkFiles<T>(value: T, found: ReadonlyMap<string, string>): T {
  const gone = Symbol("gone");
  const fileOf = (id: string) => found.get(id.toLowerCase());
  const link = (item: unknown): unknown => {
    if (typeof item === "string") {
      if (item.startsWith(DOCUMENT)) return relinkDocument(item);
      const ref = /^(?:local|media):([a-f0-9-]{36})$/i.exec(item);
      return ref ? (fileOf(ref[1]) ?? gone) : item;
    }
    if (Array.isArray(item)) return item.map(link).filter((entry) => entry !== gone);
    if (typeof item !== "object" || !item) return item;
    const next: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(item)) {
      const linked = link(entry);
      // Without its file, a picture of a gallery is nothing.
      if (linked === gone && key === "source") return gone;
      next[key] = linked === gone ? null : linked;
    }
    return next;
  };
  const relinkBlock = (node: Block): Block => {
    const { localMediaId, ...kept } = node.props;
    const props = link(typeof localMediaId === "string" ? { ...kept, url: `local:${localMediaId}` } : node.props) as Block["props"];
    return props.url === null
      ? { id: node.id, type: "callout", props: { content: "Aquí había un archivo que no venía en la copia." }, children: [] }
      : { ...node, props, children: node.children.map(relinkBlock) };
  };
  const relinkDocument = (body: string) => {
    try {
      return DOCUMENT + JSON.stringify((JSON.parse(body.slice(DOCUMENT.length)) as Block[]).map(relinkBlock));
    } catch {
      // Not a document. Whoever reads the blocks discards it next.
      return body;
    }
  };
  return link(value) as T;
}
