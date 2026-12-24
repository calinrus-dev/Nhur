import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { View, type TextInput } from "react-native";
import { isSupabaseConfigured } from "@/auth/supabase.client";
import { useSession } from "@/auth/session-provider";
import { enabledProviders, signInWithProvider, type SocialProviderName } from "@/auth/social-auth.service";
import { BirthDateField } from "@/features/safety/birth-date";
import { usePendingBirth, useRegistrationGate } from "@/features/safety/registration";
import { catalogDestination } from "@/features/social/content-links";
import { Button, Divider, Field, IconButton, Notice, routes, Segmented, T } from "@/ui";
import { AuthStage } from "./stage";
import { birthDateProblem, validateCredentials, type AuthMode } from "./validation";

const providerNames: Record<SocialProviderName, string> = { google: "Google", facebook: "Facebook", apple: "Apple" };
export function AuthScreen() {
  const router = useRouter();
  const { user, ready, signIn, signUp } = useSession();
  // The account-scoped provider remounts this screen when signup establishes a session.
  const { mode: requestedMode, nextResource, nextId } = useLocalSearchParams<{
    mode?: string; nextResource?: string; nextId?: string;
  }>();
  const mode: AuthMode = requestedMode === "register" ? "register" : "login";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [birthDate, setBirthDate] = useState<string | null>(null), gate = useRegistrationGate();
  const inFlight = useRef(false);
  const passwordInput = useRef<TextInput>(null);
  useEffect(() => {
    if (ready && user) {
      router.replace(mode === "register" ? "/onboarding" : (catalogDestination(nextResource, nextId) ?? "/global"));
    }
  }, [ready, user, router, mode, nextResource, nextId]);

  /** Both ways of creating an account ask first. The date is sent once the account exists. */
  function passesAge() {
    const problem = birthDateProblem(birthDate, gate.closed);
    if (problem?.closes) gate.close();
    if (problem) setError(problem.message);
    else usePendingBirth.setState({ birthDate });
    return !problem;
  }
  async function submit() {
    if (inFlight.current || !ready) return;
    setError(null);
    setNotice(null);
    const invalid = validateCredentials(email, password, mode);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (mode === "register" && !passesAge()) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await (mode === "login" ? signIn : signUp)(
        email,
        password,
      );
      if (!result.ok) setError(result.error.message);
      else if (mode === "register" && !result.value) {
        setNotice(
          "Revisa tu correo. Si el registro está disponible para esta dirección, recibirás un enlace para confirmar tu cuenta. Después podrás entrar aquí.",
        );
        setPassword("");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function changeMode(next: AuthMode) {
    router.setParams({ mode: next });
    setError(null);
    setNotice(null);
    setPassword("");
  }
  async function socialLogin(provider: SocialProviderName) {
    if (inFlight.current) return;
    setError(null);
    if (mode === "register" && !passesAge()) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await signInWithProvider(provider, mode === "register");
      if (!result.ok) setError(result.error.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!isSupabaseConfigured)
    return (
      <AuthStage title="Bienvenida">
        <View style={{ gap: 6 }}>
          <T variant="heading">Entra a mirar</T>
          <T variant="callout" tone="muted">Explora Entornos, habla en sus Canales y crea un personaje. Todo lo que hagas se queda en este dispositivo.</T>
        </View>
        <Button full size="lg" iconRight="forward" onPress={() => router.push(routes.global())}>Explorar Nhur</Button>
      </AuthStage>
    );
  const registering = mode === "register";
  return (
    <AuthStage title={registering ? "Crear cuenta" : "Entrar"}>
      <Segmented
        label="Acceso"
        value={mode}
        onChange={changeMode}
        options={[
          { value: "login", label: "Entrar" },
          { value: "register", label: "Crear cuenta" },
        ]}
      />
      {registering && <BirthDateField editable={!busy} onChange={setBirthDate} />}
      {enabledProviders.length > 0 && (
        <View style={{ gap: 10 }}>
          {enabledProviders.map((provider) => (
            <Button key={provider} full variant="glass" disabled={busy || !ready} onPress={() => void socialLogin(provider)}>
              {`Continuar con ${providerNames[provider]}`}
            </Button>
          ))}
          <Divider label="o con tu correo" />
        </View>
      )}
      <Field
        label="Correo"
        value={email}
        onChangeText={setEmail}
        placeholder="tu@correo.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordInput.current?.focus()}
        editable={!busy}
      />
      <Field
        ref={passwordInput}
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!visible}
        placeholder={registering ? "Al menos 8 caracteres" : "Tu contraseña"}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={registering ? "new-password" : "current-password"}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        editable={!busy}
        right={<IconButton icon={visible ? "eyeOff" : "eye"} size="sm" label={visible ? "Ocultar contraseña" : "Mostrar contraseña"} onPress={() => setVisible(!visible)} />}
      />
      {!!error && <Notice tone="danger">{error}</Notice>}
      {!!notice && <Notice>{notice}</Notice>}
      <Button full size="lg" iconRight="forward" loading={busy} disabled={!ready} onPress={() => void submit()}>
        {registering ? "Crear mi cuenta" : "Entrar"}
      </Button>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 8 }}>
        {!registering && <Button size="sm" variant="ghost" href="/forgot-password">He olvidado la contraseña</Button>}
        <Button size="sm" variant="ghost" href={routes.global()}>Mirar sin cuenta</Button>
        {registering && <Button size="sm" variant="ghost" href="/safety">Normas y cuidado</Button>}
      </View>
    </AuthStage>
  );
}
