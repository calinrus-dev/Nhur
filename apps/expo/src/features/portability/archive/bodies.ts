import { blocksToText, textToBlocks, validateBlocks } from "@nhur/blocks";
import type { BodyTools } from "@nhur/domain";

const DOCUMENT = "[nhur:document:v1]\n";
const draftBody = (body: string) => (body.startsWith(DOCUMENT) && !textToBlocks(body).length ? null : body);
export const bodyTools: BodyTools = {
  draft: draftBody,
  clean: (body) => (validateBlocks(textToBlocks(body)) ? draftBody(body) : null),
  credit: (body, line) => {
    if (draftBody(body) === null) return null;
    const written = blocksToText([{ id: "autoria", type: "callout", props: { content: line }, children: [] }, ...textToBlocks(body).filter((block) => block.id !== "autoria")]);
    return draftBody(written);
  },
};
