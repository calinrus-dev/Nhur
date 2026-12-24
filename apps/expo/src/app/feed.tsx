import { Redirect } from "expo-router";
import { routes } from "@/ui";

export default function Feed() {
  return <Redirect href={routes.global()} />;
}
