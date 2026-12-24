import type { RolePermission } from "../social/model";

export interface PowerGroup { id: "people" | "content" | "channels" | "space"; name: string; powers: { id: RolePermission; name: string; explanation: string }[] }
/** Every permission once, with what it lets someone do. */
export const powerGroups: readonly PowerGroup[] = [
  { id: "people", name: "Personas", powers: [
    { id: "mute_members", name: "Silenciar", explanation: "Impide que alguien escriba, 30 días como mucho." },
    { id: "kick_members", name: "Sacar", explanation: "Saca a alguien, que puede volver a entrar." },
    { id: "ban_members", name: "Vetar", explanation: "Saca a alguien y no le deja volver." },
    { id: "hide_profiles", name: "Ocultar perfiles", explanation: "Esconde un perfil que rompe las normas." },
    { id: "manage_invites", name: "Invitar", explanation: "Crea y anula invitaciones." },
  ] },
  { id: "content", name: "Contenido", powers: [
    { id: "delete_messages", name: "Retirar mensajes", explanation: "Quita mensajes de otras personas y atiende denuncias." },
    { id: "review_entries", name: "Revisar", explanation: "Aprueba Entradas y páginas de wiki que esperan." },
    { id: "hide_entries", name: "Ocultar Entradas", explanation: "Esconde una Entrada. Se puede devolver." },
    { id: "delete_entries", name: "Eliminar Entradas", explanation: "Retira una Entrada del todo." },
    { id: "publish_global", name: "Destacar en Global", explanation: "Enseña Entradas del Entorno a todo el mundo." },
  ] },
  { id: "channels", name: "Canales", powers: [
    { id: "view_private_channels", name: "Entrar en los privados", explanation: "Lee los Canales con candado sin invitación." },
    { id: "manage_channels", name: "Organizar Canales", explanation: "Los crea, los ordena y cambia sus ajustes." },
    { id: "delete_channels", name: "Archivar Canales", explanation: "Los retira de la lista y los recupera." },
  ] },
  { id: "space", name: "Entorno", powers: [
    { id: "manage_space", name: "Cambiar el Entorno", explanation: "Aspecto, Inicio, normas, filtros y votaciones." },
    { id: "manage_roles", name: "Repartir roles", explanation: "Crea y da roles por debajo del suyo." },
  ] },
];
const help: RolePermission[] = ["review_entries", "manage_invites"];
const moderation: RolePermission[] = [...help, "mute_members", "hide_profiles", "delete_messages", "hide_entries", "view_private_channels"];
export const powerPresets: readonly { id: "help" | "moderation" | "administration"; name: string; explanation: string; permissions: readonly RolePermission[] }[] = [
  { id: "help", name: "Ayuda", explanation: "Recibe a la gente y revisa lo que se publica.", permissions: help },
  { id: "moderation", name: "Moderación", explanation: "Además, cuida la convivencia.", permissions: moderation },
  { id: "administration", name: "Administración", explanation: "Todo lo que se puede dar.", permissions: powerGroups.flatMap((group) => group.powers.map((power) => power.id)) },
];
/** Starting point that matches a set of permissions exactly. */
export const powerPresetOf = (permissions: readonly RolePermission[]) =>
  powerPresets.find((preset) => preset.permissions.length === new Set(permissions).size && preset.permissions.every((id) => permissions.includes(id)))?.id;
