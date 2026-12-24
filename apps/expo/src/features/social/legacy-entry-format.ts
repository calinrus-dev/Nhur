export type LegacyEntryParagraph = {
  content: string;
  align?: "center";
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
};

type LegacyFormat = Omit<LegacyEntryParagraph, "content">;

const PREFIX_PATTERN = /^((?:\[[cbisu]{1,5}\]){1,5})/i;

function parseLine(line: string): { content: string; format: LegacyFormat; key: string } {
  const match = PREFIX_PATTERN.exec(line);
  if (!match) {
    return { content: line, format: {}, key: "" };
  }

  const prefixBlock = match[1] ?? "";
  const rest = line.slice(prefixBlock.length);
  if (rest.trim().length === 0) {
    return { content: line, format: {}, key: "" };
  }

  const format: LegacyFormat = {};
  for (let i = 0; i < prefixBlock.length; i += 1) {
    const ch = prefixBlock.charAt(i).toUpperCase();
    if (ch === "C") {
      format.align = "center";
    } else if (ch === "B") {
      format.bold = true;
    } else if (ch === "I") {
      format.italic = true;
    } else if (ch === "U") {
      format.underline = true;
    } else if (ch === "S") {
      format.strike = true;
    }
  }

  const key =
    (format.align ? "C" : "") +
    (format.bold ? "B" : "") +
    (format.italic ? "I" : "") +
    (format.underline ? "U" : "") +
    (format.strike ? "S" : "");

  return { content: rest, format, key };
}

export function parseLegacyEntry(input: string): LegacyEntryParagraph[] {
  const normalized = input.replace(/\r\n?/g, "\n");
  if (normalized.trim().length === 0) {
    return [];
  }

  const lines = normalized.split("\n");
  const paragraphs: LegacyEntryParagraph[] = [];
  let currentKey: string | null = null;

  for (const line of lines) {
    const parsed = parseLine(line);
    const last = paragraphs[paragraphs.length - 1];
    if (last && currentKey === parsed.key) {
      last.content += "\n" + parsed.content;
    } else {
      paragraphs.push({ content: parsed.content, ...parsed.format });
      currentKey = parsed.key;
    }
  }

  return paragraphs;
}
