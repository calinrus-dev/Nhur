import { Redirect, type Href } from "expo-router";

/** Packs live in the library. This address is only a way in. */
export default function Packs() {
  return <Redirect href={"/library?tab=packs" as Href} />;
}
