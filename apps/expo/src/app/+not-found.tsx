import { useRouter } from "@/hooks/use-router";
import Head from "expo-router/head";
import { Button, Empty, routes, Screen, ScreenHeader } from "@/ui";

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen title="Página no encontrada" header={<ScreenHeader title="Página no encontrada" />}>
      <Head>
        <meta name="robots" content="noindex" />
      </Head>
      <Empty icon="compass" title="Aquí no hay nada" body="El enlace puede estar incompleto o haber cambiado." action={{ children: "Ir a Inicio", onPress: () => router.replace(routes.global()) }} />
      <Button variant="ghost" icon="search" onPress={() => router.replace(routes.search())} style={{ alignSelf: "center" }}>Buscar en Nhur</Button>
    </Screen>
  );
}
