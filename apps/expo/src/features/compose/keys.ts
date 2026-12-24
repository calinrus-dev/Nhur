import { useEffect, useEffectEvent } from "react";
import { Platform } from "react-native";
import { isWebAddress, blocksToMarkdown, htmlToBlocks, markdownToBlocks, videoEmbed, type LooseBlock } from "@nhur/blocks";
import * as Clipboard from "expo-clipboard";
import { useOwnerId } from "@/data/social/selectors";
import { toast } from "@/ui";
import { blockAt, isInside, keepCopy, readCopy, type Composer } from "./composer";
import { isBlankText } from "./document";
import { setLink, toggleMark, type MarkKey } from "./format";
import { keepPicture, reason } from "./pictures";

const web = Platform.OS === "web";
type MenuKey = "ArrowUp" | "ArrowDown" | "Enter" | "Escape";
let menu: ((key: MenuKey) => boolean) | null = null;
/** The open menu of blocks or mentions gets these keys before the text does. Its answer tells whether it used them. */
export function useMenuKeys(handler: (key: MenuKey) => boolean) {
  const handle = useEffectEvent(handler);
  useEffect(() => {
    const mine = (key: MenuKey) => handle(key);
    menu = mine;
    return () => {
      if (menu === mine) menu = null;
    };
  }, []);
}
/** Enter of an on-screen keyboard. */
export const menuTakes = (key: MenuKey) => menu?.(key) ?? false;

export async function copyPicked(composer: Composer, cut = false) {
  const blocks = composer.pickedBlocks(), text = blocksToMarkdown(blocks);
  try {
    await Clipboard.setStringAsync(text);
  } catch {
    return void toast.error("No se ha podido copiar.");
  }
  keepCopy(text, blocks);
  if (cut) composer.removePicked();
  else toast.success(blocks.length === 1 ? "Bloque copiado." : `${blocks.length} bloques copiados.`);
}

const marks: Record<string, MarkKey> = { b: "bold", i: "italic", u: "underline", e: "code" };
/** Shortcuts of a physical keyboard. `true` when the key has done something. */
function press(composer: Composer, event: KeyboardEvent, open: { menu: (id: string) => void; link: () => void }): boolean {
  const { key, shiftKey: shift, altKey: alt } = event, command = event.ctrlKey || event.metaKey, letter = key.toLowerCase();
  const state = composer.getState(), { picked, active } = state;
  const field = composer.fieldOf(event.target) !== undefined;
  if (command && !alt && letter === "z") return (shift ? composer.redo() : composer.undo(), true);
  if (command && !alt && letter === "y") return (composer.redo(), true);
  if (picked.length) {
    if (command) {
      if (letter === "a") composer.pick(state.order);
      else if (letter === "c" || letter === "x") void copyPicked(composer, letter === "x");
      else if (letter === "d") composer.duplicatePicked();
      else return false;
      return true;
    }
    const by = key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0;
    if (by && alt) composer.movePicked(by);
    else if (by && shift) composer.extendPick(by);
    else if (by) {
      const next = state.order[state.order.indexOf(picked[picked.length - 1]) + by];
      if (next) composer.pick([next]);
    } else if (key === "Backspace" || key === "Delete") composer.removePicked();
    else if (key === "Escape") composer.pick([]);
    else if (key === "Enter") composer.continueBelow(picked[picked.length - 1]);
    else return false;
    return true;
  }
  if (!field) return false;
  const text = event.target as HTMLTextAreaElement, { selectionStart: from, selectionEnd: to } = text;
  if (!command && !alt && !shift && ["ArrowUp", "ArrowDown", "Enter", "Escape"].includes(key) && menuTakes(key as MenuKey)) return true;
  const root = state.order.find((id) => isInside(state, id));
  if (key === "Escape" && root) return (composer.pick([root]), true);
  if (alt && !command && active && (key === "ArrowUp" || key === "ArrowDown")) return (composer.nudge(active, key === "ArrowUp" ? -1 : 1), true);
  if (shift && !command && !alt && root && ((key === "ArrowUp" && !from && !to) || (key === "ArrowDown" && from === text.value.length))) return (composer.pick([root]), true);
  if (!command || !active) return false;
  if (alt && "0123".includes(key)) return (composer.convert(active, (["text", "section", "subsection", "list"] as const)[Number(key)]), true);
  if (alt) return false;
  if (letter === "a" && !from && to === text.value.length) return (composer.pick(state.order), true);
  if (shift && letter === "x") return (toggleMark(composer, "strike"), true);
  if (shift) return false;
  if (marks[letter]) return (toggleMark(composer, marks[letter]), true);
  if (key === "Enter") return (composer.continueBelow(active), true);
  if (letter === "k") return (open.link(), true);
  if (letter === "d") return (composer.duplicate(active), true);
  if (key === "/") return (open.menu(active), true);
  return false;
}

const isPlain = (blocks: LooseBlock[]) => blocks.every(({ type, props }) => type === "text" && !props.textStyle && !props.marks);
/** What the clipboard has as blocks, with whichever of its two versions says more. */
export function readPasted(text: string, html: string): Parameters<Composer["paste"]>[3] {
  const kept = readCopy(text);
  if (kept) return kept;
  const rich = html ? htmlToBlocks(html) : [];
  return rich.length && !isPlain(rich) ? rich : markdownToBlocks(text);
}

/** Shortcuts and formatted paste in browsers, where the page hears every key. */
export function useEditorKeys(composer: Composer, enabled: boolean, onMenu: (id: string) => void, onLink: () => void) {
  const ownerId = useOwnerId();
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    // A sheet over the page has its own keys.
    if (event.isComposing || event.keyCode === 229 || document.querySelector('[role="dialog"]')) return;
    if (!press(composer, event, { menu: onMenu, link: onLink })) return;
    event.preventDefault();
    event.stopPropagation();
  });
  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    const data = event.clipboardData, state = composer.getState();
    if (!data || document.querySelector('[role="dialog"]')) return;
    const text = data.getData("text/plain"), html = data.getData("text/html");
    const key = composer.fieldOf(event.target), block = blockAt(state, key);
    const pictures = [...data.files].filter((file) => file.type.startsWith("image/"));
    if (pictures.length && !text) {
      event.preventDefault();
      return void Promise.all(pictures.map((file) => keepPicture(ownerId, URL.createObjectURL(file)))).then(
        (sources) => composer.paste(state.active ?? "", state.selection.end, state.selection.end, sources.map((url) => ({ type: "image", props: { url, alt: "" } }))),
        (error: unknown) => toast.error(reason(error)),
      );
    }
    if (state.picked.length && !key) {
      event.preventDefault();
      return composer.continueBelowWith(state.picked[state.picked.length - 1], readPasted(text, html));
    }
    if (!key || !block) return;
    const { selectionStart: from, selectionEnd: to } = event.target as HTMLTextAreaElement, address = text.trim();
    if (isWebAddress(address)) {
      if (from < to) {
        event.preventDefault();
        setLink(composer, { start: from, end: to }, address);
      } else if (isBlankText(block) && videoEmbed(address)) {
        event.preventDefault();
        composer.paste(key, from, to, [{ type: "video", props: { url: address } }]);
      }
      return;
    }
    if (block.type !== "text" || composer.locate(key)?.list.every((item) => item.id !== key)) return;
    const blocks = readPasted(text, html);
    if (!blocks.length || (blocks.length === 1 && blocks[0].type === "text" && !blocks[0].props.textStyle && !blocks[0].props.marks)) return;
    event.preventDefault();
    composer.paste(key, from, to, blocks);
  });
  useEffect(() => {
    if (!web || !enabled) return;
    const key = (event: KeyboardEvent) => handleKey(event), paste = (event: ClipboardEvent) => handlePaste(event);
    window.addEventListener("keydown", key, true);
    window.addEventListener("paste", paste, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("paste", paste, true);
    };
  }, [enabled]);
}
