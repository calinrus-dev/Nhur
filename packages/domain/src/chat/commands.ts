import type { DiceRequest } from "./dice";
import { parseDice } from "./dice";
import type { MessageKind } from "../social/features";

export type CommandName = "yo" | "narrar" | "ooc" | "dado";
export interface ChatCommand { name: CommandName; usage: string; hint: string; needs?: "dice" }
export const chatCommands: readonly ChatCommand[] = [
  { name: "yo", usage: "/yo", hint: "Cuenta lo que haces en tercera persona" },
  { name: "narrar", usage: "/narrar", hint: "Describe la escena con la voz del relato" },
  { name: "ooc", usage: "/ooc", hint: "Habla fuera del personaje" },
  { name: "dado", usage: "/dado 2d6+3", hint: "Tira dados y, si quieres, añade el motivo", needs: "dice" },
];
const aliases: Record<string, CommandName> = {
  yo: "yo", me: "yo", narrar: "narrar", narra: "narrar", ooc: "ooc", fuera: "ooc", dado: "dado", dados: "dado", tirar: "dado", roll: "dado",
};
const kinds: Record<Exclude<CommandName, "dado">, "action" | "narration" | "ooc"> = { yo: "action", narrar: "narration", ooc: "ooc" };

export type ParsedMessage =
  | { kind: Exclude<MessageKind, "roll" | "system">; body: string }
  | { kind: "roll"; request: DiceRequest; label: string }
  | { problem: string };

/** Turns what was written into a message. A slash that is not a command stays as text. */
export function parseCommand(text: string): ParsedMessage {
  const body = text.trim();
  const match = /^\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(body);
  const name = match && aliases[match[1].toLowerCase()];
  if (!name) return { kind: "text", body };
  const rest = (match[2] ?? "").trim();
  if (name === "dado") {
    const dice = parseDice(rest);
    return "problem" in dice ? dice : { kind: "roll", ...dice };
  }
  return rest ? { kind: kinds[name], body: rest } : { problem: `Escribe algo después de /${name}.` };
}
/** Commands to offer while the first word is still being written. */
export function suggestCommands(text: string): readonly ChatCommand[] {
  const typed = /^\/([a-z]*)$/i.exec(text)?.[1].toLowerCase();
  return typed === undefined ? [] : chatCommands.filter((command) => command.name.startsWith(typed));
}
