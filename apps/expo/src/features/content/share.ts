import { Platform, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import type { Href } from "expo-router";
import { toast } from "@/ui";

/** Shares a page of the app with the system sheet, or copies its address where there is none. */
export async function shareLink(title: string, href: Href) {
  const web = Platform.OS === "web";
  const url = web ? new URL(String(href), window.location.origin).href : "nhur:/" + String(href);
  try {
    if (!web) await Share.share({ message: `${title}\n${url}` });
    else if (typeof navigator.share === "function") await navigator.share({ title, url });
    else {
      await Clipboard.setStringAsync(url);
      toast.success("Enlace copiado.");
    }
  } catch (error) {
    // Closing the sheet of the browser also rejects.
    if (!(error instanceof Error && error.name === "AbortError")) toast.error("No se ha podido compartir.");
  }
}
