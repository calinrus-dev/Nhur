import type { Block } from "../entities/block";
import type { BlockVote } from "../social/features";

/** A `poll` block. With `answers` it is a quiz question that has a right answer. */
export interface PollQuestion {
  kind: "poll" | "quiz";
  question: string;
  options: string[];
  /** Several options can be chosen at once. */
  multiple: boolean;
  /** Indexes of the right options. Empty in a plain poll. */
  answers: number[];
  explanation?: string;
}
const DOCUMENT_PREFIX = "[nhur:document:v1]\n";

export function readQuestion(block: Pick<Block, "type" | "props">): PollQuestion | null {
  const { question, options, answers, explanation, multiple } = block.props;
  if (block.type !== "poll" || typeof question !== "string" || !Array.isArray(options)) return null;
  const right = Array.isArray(answers)
    ? [...new Set(answers.filter((answer): answer is number => Number.isInteger(answer) && answer >= 0 && answer < options.length))]
    : [];
  return {
    kind: right.length ? "quiz" : "poll",
    question,
    options: options.map(String),
    multiple: multiple === true || right.length > 1,
    answers: right,
    ...(typeof explanation === "string" && explanation.trim() ? { explanation } : {}),
  };
}

/** Blocks of a serialized document in reading order, nested ones included. Contents behind a payment stay out. */
export function documentBlocks(body: string): Block[] {
  if (!body.startsWith(DOCUMENT_PREFIX)) return [];
  let roots: unknown;
  try {
    roots = JSON.parse(body.slice(DOCUMENT_PREFIX.length));
  } catch {
    return [];
  }
  const found: Block[] = [];
  const walk = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (found.length >= 200) return;
      if (typeof node !== "object" || !node || typeof node.id !== "string" || typeof node.props !== "object" || !node.props) continue;
      found.push(node as Block);
      if (node.type !== "locked") walk(node.children);
    }
  };
  walk(roots);
  return found;
}
/** Polls written as plain text get their id from the position, so the body only tells whether there is one. */
export function findQuestion(body: string, blockId: string): PollQuestion | null {
  if (body.startsWith(DOCUMENT_PREFIX)) {
    const block = documentBlocks(body).find((item) => item.id === blockId);
    return block ? readQuestion(block) : null;
  }
  return /^poll-\d{1,3}$/.test(blockId) && body.includes("[poll:")
    ? { kind: "poll", question: "", options: Array.from({ length: 10 }, () => ""), multiple: false, answers: [] }
    : null;
}

export const isRightAnswer = (question: PollQuestion, choices: readonly number[]) =>
  choices.length === question.answers.length && choices.every((choice) => question.answers.includes(choice));

export interface QuizScore { total: number; answered: number; right: number }
/** Result of one person. Unanswered questions count as pending, not as mistakes. */
export function quizScore(blocks: readonly Pick<Block, "id" | "type" | "props">[], votes: readonly BlockVote[]): QuizScore {
  const score: QuizScore = { total: 0, answered: 0, right: 0 };
  for (const block of blocks) {
    const question = readQuestion(block);
    if (question?.kind !== "quiz") continue;
    score.total++;
    const vote = votes.find((item) => item.blockId === block.id);
    if (!vote) continue;
    score.answered++;
    if (isRightAnswer(question, vote.choices)) score.right++;
  }
  return score;
}
/** Votes per option, in the order of the options. */
export function countVotes(options: number, votes: readonly BlockVote[]): number[] {
  const counts = Array.from({ length: options }, () => 0);
  for (const vote of votes) for (const choice of vote.choices) if (choice < options) counts[choice]++;
  return counts;
}
