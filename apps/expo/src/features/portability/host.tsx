import { ExportHost } from "./export-sheet";
import { MoveChannelHost } from "./move-sheet";
import { TransferHost } from "./transfer-sheet";

/** Sheets of this area. Goes once, in the root layout. */
export function PortabilityHost() {
  return (
    <>
      <ExportHost />
      <MoveChannelHost />
      <TransferHost />
    </>
  );
}
