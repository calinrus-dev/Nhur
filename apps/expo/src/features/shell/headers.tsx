import type { ReactNode } from "react";
import { useRouter } from "@/hooks/use-router";
import { useText } from "@/i18n";
import { IconButton, routes, ScreenHeader, T } from "@/ui";

/** The same bar on the five destinations: where you are, and Search, which never moves. */
export function MainHeader({ title, children, right }: { title: string; children?: ReactNode; right?: ReactNode }) {
  const router = useRouter(), { nav: t } = useText();
  return (
    <ScreenHeader back={false} right={<>{right}<IconButton icon="search" label={t.search} onPress={() => router.push(routes.search())} /></>}>
      {children ?? <T variant="title" numberOfLines={1} style={{ paddingLeft: 6 }}>{title}</T>}
    </ScreenHeader>
  );
}
