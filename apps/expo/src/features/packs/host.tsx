import { BringSheet } from "./bring-sheet";
import { CopySheet } from "./copy-sheet";
import { ArrivedSheet, EditSheet, PackSheet } from "./pack-sheet";
import { PasteSheet } from "./paste-sheet";
import { closePackView, usePackSheets } from "./sheets";
import { UseSheet } from "./use-sheet";

/** Goes once, at the root. Draws whatever `openCopySheet`, `openPasteSheet` and the rest ask for. */
export function PackHost() {
  const { view, open, turn } = usePackSheets(), common = { open, onClose: closePackView };
  switch (view?.name) {
    case "copy": return <CopySheet key={turn} {...common} source={view.source} />;
    case "paste": return <PasteSheet key={turn} {...common} target={view.target} />;
    case "use": return <UseSheet key={turn} {...common} {...view} />;
    case "pack": return <PackSheet key={turn} {...common} id={view.id} />;
    case "arrived": return <ArrivedSheet key={turn} {...common} pack={view.pack} />;
    case "edit": return <EditSheet key={turn} {...common} pack={view.pack} />;
    case "bring": return <BringSheet key={turn} {...common} code={view.code} />;
    default: return null;
  }
}
