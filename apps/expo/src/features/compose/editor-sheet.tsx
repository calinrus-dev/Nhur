import type { ComponentProps } from "react";
import { Sheet } from "@/ui";
import { ComposerProvider, useComposer } from "./composer";

/** A sheet is drawn above every screen, outside the editor: what it holds needs the page handed to it. */
export function EditorSheet({ children, ...props }: ComponentProps<typeof Sheet>) {
  const composer = useComposer();
  return <Sheet {...props}><ComposerProvider value={composer}>{children}</ComposerProvider></Sheet>;
}
