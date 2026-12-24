import type { DiceRoll } from "../social/features";

export interface DiceRequest { count: number; sides: number; modifier: number }
export const diceLabelLimit = 80;

const formula = /^(\d{0,4})d(\d{1,5})(?:\s*([+-])\s*(\d{1,4}))?(?=\s|$)/i;
const looksLikeDice = /^\d*d\d/i;

/** Reads `2d6+3 motivo`. Without a formula it is one d20, so `/dado percepción` works. */
export function parseDice(text: string): { request: DiceRequest; label: string } | { problem: string } {
  const source = text.trim();
  const match = formula.exec(source);
  if (!match) {
    if (looksLikeDice.test(source)) return { problem: "Escribe la tirada como 2d6+3." };
    return { request: { count: 1, sides: 20, modifier: 0 }, label: source.slice(0, diceLabelLimit) };
  }
  const [whole, count, sides, sign, modifier] = match;
  const request = {
    count: count ? Number(count) : 1,
    sides: Number(sides),
    modifier: modifier ? Number(sign + modifier) : 0,
  };
  if (request.count < 1 || request.count > 100) return { problem: "Tira entre 1 y 100 dados a la vez." };
  if (request.sides < 2 || request.sides > 1000) return { problem: "Los dados tienen entre 2 y 1.000 caras." };
  return { request, label: source.slice(whole.length).trim().slice(0, diceLabelLimit) };
}
export const diceFormula = ({ count, sides, modifier }: DiceRequest) =>
  `${count}d${sides}${modifier ? (modifier > 0 ? "+" : "-") + Math.abs(modifier) : ""}`;

/** `random` returns a number from 0 to 1, without reaching 1. */
export function rollDice(request: DiceRequest, label: string, random: () => number): DiceRoll {
  const dice = Array.from({ length: request.count }, () => Math.floor(random() * request.sides) + 1);
  return {
    ...pendingRoll(request, label),
    dice,
    total: dice.reduce((sum, value) => sum + value, request.modifier),
  };
}
/** A roll the server has not answered yet. It has no dice, so nobody sees a number that later changes. */
export const pendingRoll = (request: DiceRequest, label: string): DiceRoll => ({
  formula: diceFormula(request),
  dice: [],
  sides: request.sides,
  modifier: request.modifier,
  total: 0,
  ...(label ? { label } : {}),
});
/** Text of a roll for previews, search and screen readers. Same wording as the server. */
export const rollText = (roll: DiceRoll) =>
  [roll.label, roll.dice.length ? `${roll.formula} = ${roll.total}` : roll.formula].filter(Boolean).join(" · ");
/** Every die at its best or worst value. */
export const rollExtreme = (roll: DiceRoll): "best" | "worst" | null =>
  !roll.dice.length ? null
    : roll.dice.every((value) => value === roll.sides) ? "best"
      : roll.dice.every((value) => value === 1) ? "worst"
        : null;
