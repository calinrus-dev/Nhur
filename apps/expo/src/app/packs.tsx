import type { Href } from "expo-router";
import { Relocate } from "@/ui";

/** Packs live in the library. This address is only a way in. */
export default function Packs() {
  return <Relocate href={"/library?tab=packs" as Href} />;
}
