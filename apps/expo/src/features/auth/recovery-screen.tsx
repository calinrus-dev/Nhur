import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { isSupabaseConfigured } from "@/auth/supabase.client";
import { useSession } from "@/auth/session-provider";
import { exchangeAuthCode, requestPasswordReset, updatePassword } from "@/auth/social-auth.service";
import { Button, Field, IconButton, Notice, T, useTheme } from "@/ui";
import { AuthStage } from "./stage";

export function RecoveryScreen({ reset = false }: { reset?: boolean }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(false);
  const pending = useRef(false),
    router = useRouter(),
    { user, ready } = useSession();
  async function submit() {
    if (pending.current) return;
    setMessage("");
    setError(false);
    if (reset && password !== confirm) {
      setError(true);
      setMessage("Las contraseñas no coinciden.");
      return;
    }
    pending.current = true;
    setBusy(true);
    const result = await (reset
      ? updatePassword(password)
      : requestPasswordReset(email));
    pending.current = false;
    setBusy(false);
    setError(!result.ok);
    setMessage(
      result.ok
        ? reset
          ? "Contraseña actualizada. Ya puedes volver a Nhur."
          : "Si esta dirección tiene una cuenta, recibirá un enlace. Ábrelo en este mismo navegador o dispositivo."
        : result.error.message,
    );
  }
  if (!isSupabaseConfigured)
    return (
      <AuthStage title="Acceso">
        <T variant="heading">Aquí no hace falta contraseña</T>
        <T variant="callout" tone="muted">La demostración guarda tus cambios en este dispositivo.</T>
        <Button full onPress={() => router.replace("/global")}>Explorar Nhur</Button>
      </AuthStage>
    );
  const eye = <IconButton icon={visible ? "eyeOff" : "eye"} size="sm" label={visible ? "Ocultar contraseña" : "Mostrar contraseña"} onPress={() => setVisible(!visible)} />;
  return (
    <AuthStage title={reset ? "Nueva contraseña" : "Recuperar el acceso"}>
      <View style={{ gap: 6 }}>
        <T variant="heading">{reset ? "Elige una contraseña nueva" : "Recupera tu cuenta"}</T>
        <T variant="callout" tone="muted">{reset ? "Al menos 8 caracteres." : "Te enviamos un enlace para volver a entrar."}</T>
      </View>
      {!reset ? (
        <Field label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" returnKeyType="send" onSubmitEditing={() => void submit()} />
      ) : user ? (
        <>
          <Field label="Nueva contraseña" value={password} onChangeText={setPassword} secureTextEntry={!visible} autoComplete="new-password" right={eye} />
          <Field label="Repítela" value={confirm} onChangeText={setConfirm} secureTextEntry={!visible} autoComplete="new-password" returnKeyType="go" onSubmitEditing={() => void submit()} />
        </>
      ) : (
        <Notice tone={ready ? "warning" : "info"}>{ready ? "Pide un enlace de recuperación para continuar." : "Comprobando tu sesión…"}</Notice>
      )}
      {!!message && <Notice tone={error ? "danger" : "success"}>{message}</Notice>}
      <Button full loading={busy} disabled={reset && !user} onPress={() => void submit()}>{reset ? "Guardar contraseña" : "Enviar enlace"}</Button>
      <Button full variant="ghost" onPress={() => router.replace(reset && user ? "/global" : "/")}>{reset && user ? "Volver a Nhur" : "Volver"}</Button>
    </AuthStage>
  );
}
export function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; intent?: string }>(),
    [message, setMessage] = useState(""),
    router = useRouter(),
    theme = useTheme();
  useEffect(() => {
    let active = true;
    const code = typeof params.code === "string" ? params.code : "";
    if (!code) return;
    void exchangeAuthCode(code).then((result) => {
      if (!active) return;
      if (result.ok)
        router.replace(params.intent === "recovery" ? "/reset-password" : params.intent === "welcome" ? "/onboarding" : "/global");
      else setMessage(result.error.message);
    });
    return () => {
      active = false;
    };
  }, [params.code, params.intent, router]);
  const failure =
    message ||
    (!params.code
      ? "El enlace no es válido o ha caducado. Vuelve al acceso para solicitar uno nuevo."
      : "");
  return (
    <AuthStage title="Entrando">
      {failure ? (
        <>
          <Notice tone="danger">{failure}</Notice>
          <Button full onPress={() => router.replace("/")}>Volver al acceso</Button>
        </>
      ) : (
        <View style={{ alignItems: "center", gap: 14, paddingVertical: 18 }}>
          <ActivityIndicator color={theme.accentInk} />
          <T tone="muted">Abriendo tu universo…</T>
        </View>
      )}
    </AuthStage>
  );
}
