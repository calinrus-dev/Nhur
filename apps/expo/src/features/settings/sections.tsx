import { useState, type ReactNode } from "react";
import { Linking, Platform, View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { defaultPrivacy, ownDirectPolicy, ownPrivacy, privacyOptions, type DirectPolicy, type PrivacyPreferences } from "@nhur/domain";
import { useSession } from "@/auth/session-provider";
import { useSound, type SoundCue } from "@/components/sound-provider";
import { Outbox } from "@/features/activity/outbox";
import { usePushSwitch } from "@/features/activity/push";
import { canConfigureBots } from "@/features/bots/access";
import { AppMap } from "@/features/shell/app-map";
import { openStatus } from "@/features/shell/status-sheet";
import { DeleteAccount } from "@/features/social/delete-account";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { changeLanguage, languages, useLanguage, useText, type Language } from "@/i18n";
import { changeDevicePrefs, useDevicePrefs } from "@/hooks/use-device-prefs";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Avatar, Button, Card, Chip, confirm, Empty, Notice, routes, Row, Segmented, Slider, Switch, T, toast } from "@/ui";
import { EffectsCard } from "./effects";
import { Density } from "./look";

function usePrivacy() {
  const { update } = useSocialActions(), privacy = useSocialSelector(ownPrivacy);
  const change = (patch: Partial<PrivacyPreferences>) => void update((s) => ({ ...s, privacy: { ...(s.privacy ?? defaultPrivacy), ...patch } }));
  return { privacy, change };
}
function Choice<V extends string>({ title, detail, value, options, onChange }: { title: string; detail?: string; value: V; options: readonly (readonly [V, string])[]; onChange: (value: V) => void }) {
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <T variant="subheading">{title}</T>
        {!!detail && <T variant="caption" tone="muted">{detail}</T>}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map(([option, label]) => <Chip key={option} selected={value === option} onPress={() => onChange(option)}>{label}</Chip>)}
      </View>
    </Card>
  );
}
function Toggle({ title, subtitle, value, onChange }: { title: string; subtitle: string; value: boolean; onChange: (value: boolean) => void }): ReactNode {
  return <Row title={title} subtitle={subtitle} right={<Switch label={title} value={value} onChange={onChange} />} />;
}

export function Accessibility() {
  const reduced = useReducedMotion();
  const size = useDevicePrefs((prefs) => prefs.textSize), contrast = useDevicePrefs((prefs) => prefs.contrast), { accessibility: t } = useText().settings;
  return (
    <>
      <Card>
        <T variant="subheading">{t.size}</T>
        <Segmented label={t.size} value={size} onChange={(textSize) => changeDevicePrefs(() => ({ textSize }))} options={(["normal", "large", "largest", "huge"] as const).map((value) => ({ value, label: t.sizes[value] }))} />
        <T variant="callout" tone="muted">{t.sizeSample}</T>
      </Card>
      <Card style={{ padding: 8 }}>
        <Toggle title={t.contrast} subtitle={t.contrastLine} value={contrast} onChange={(next) => changeDevicePrefs(() => ({ contrast: next }))} />
      </Card>
      <EffectsCard />
      <Density />
      <Card>
        <T variant="subheading">{t.device}</T>
        <T variant="callout" tone="muted">{reduced ? t.motionReduced : t.motionFree}</T>
        <T variant="callout" tone="muted">{Platform.OS === "web" ? t.sizeWeb : t.sizePhone}</T>
        {Platform.OS === "android" && <Button size="sm" variant="glass" icon="external" onPress={() => void Linking.sendIntent("android.settings.ACCESSIBILITY_SETTINGS").catch(() => toast.error(t.cannotOpen))}>{t.openAndroid}</Button>}
      </Card>
    </>
  );
}

const cues: SoundCue[] = ["navigate", "send", "notification", "call"];
export function Alerts() {
  const play = useSound(), { privacy, change } = usePrivacy(), banners = useDevicePrefs((prefs) => prefs.banners), push = usePushSwitch(), { alerts: t } = useText().settings;
  return (
    <>
      {push && (
        <Card style={{ padding: 8 }}>
          <Toggle title={t.closed} subtitle={t.closedLine} value={push.on} onChange={(on) => void push.change(on)} />
          {push.denied && <Row icon="alert" title={t.denied} subtitle={t.deniedLine} onPress={() => void Linking.openSettings()} />}
          <T variant="caption" tone="faint" style={{ paddingHorizontal: 12, paddingBottom: 6 }}>{t.route}</T>
        </Card>
      )}
      <Card style={{ padding: 8 }}>
        <Toggle title={t.banners} subtitle={t.bannersLine} value={banners} onChange={(next) => changeDevicePrefs(() => ({ banners: next }))} />
      </Card>
      <Card>
        <View style={{ margin: -8 }}><Toggle title={t.sounds} subtitle={t.soundsLine} value={privacy.sounds} onChange={(sounds) => change({ sounds })} /></View>
        {privacy.sounds && (
          <>
            <Slider label={t.volume} value={privacy.soundVolume} step={0.05} onChange={(soundVolume) => change({ soundVolume })} format={(value) => t.percent(Math.round(value * 100))} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {cues.map((cue) => <Chip key={cue} icon="play" onPress={() => play(cue)}>{t.cues[cue]}</Chip>)}
            </View>
          </>
        )}
      </Card>
      <Notice icon="bellOff">{t.mute}</Notice>
    </>
  );
}

const named = <V extends string>(values: readonly V[], names: Record<V, string>) => values.map((value) => [value, names[value]] as const);
export function Privacy() {
  const { mutate } = useSocialActions(), { demo } = useSocialStatus(), { privacy, change } = usePrivacy(), { settings: { privacy: t }, shell } = useText();
  const policy = useSocialSelector(ownDirectPolicy), offered = useSocialSelector(privacyOptions);
  async function changePolicy(next: DirectPolicy) {
    const result = await mutate({ type: "direct_policy", policy: next });
    if (!result.ok) toast.error(result.error.message);
  }
  return (
    <>
      <Card style={{ padding: 8 }}><Row icon="circle" title={t.status} subtitle={shell.presence[privacy.status]} onPress={openStatus} /></Card>
      {demo ? (
        <Choice title={t.write} value={privacy.directMessages} onChange={(directMessages) => change({ directMessages })} options={named(offered.directMessages, t.directMessages)} />
      ) : (
        <Choice title={t.write} value={policy} onChange={(next) => void changePolicy(next)} options={named(offered.directPolicy, t.directPolicy)} />
      )}
      <Choice title={t.presence} value={privacy.presence} onChange={(presence) => change({ presence })} options={named(offered.presence, t.presenceOptions)} />
      <Choice title={t.receipts} detail={t.receiptsLine} value={privacy.receipts} onChange={(receipts) => change({ receipts })} options={named(offered.receipts, t.receiptsOptions)} />
      <Notice icon="mask">{t.mask}</Notice>
    </>
  );
}

export function Blocked() {
  const { mutate } = useSocialActions(), { blocked: t } = useText().settings;
  const blocked = useSocialSelector((s) => s.blocked), accounts = useSocialSelector((s) => s.blockedAccounts);
  if (!blocked.length) return <Empty icon="userCheck" {...t.none} />;
  async function unblock(userId: string, name: string) {
    const result = await mutate({ type: "unblock", userId });
    if (result.ok) toast.success(t.done(name));
    else toast.error(result.error.message);
  }
  return (
    <Card style={{ padding: 8 }}>
      {blocked.map((userId) => {
        const name = accounts?.find((account) => account.userId === userId)?.name ?? t.unnamed(userId.slice(-6));
        return <Row key={userId} left={<Avatar name={name} size={38} />} title={name} right={<Button size="sm" variant="glass" onPress={() => void unblock(userId, name)}>{t.unblock}</Button>} />;
      })}
    </Card>
  );
}

export function Help() {
  const router = useRouter(), { help, licences } = useText().settings;
  return (
    <>
      <Card><AppMap /></Card>
      <Card style={{ gap: 16 }}>
        {help.answers.map(([question, answer]) => (
          <View key={question} style={{ gap: 3 }}>
            <T variant="subheading">{question}</T>
            <T variant="callout" tone="muted">{answer}</T>
          </View>
        ))}
      </Card>
      <Card style={{ padding: 8 }}><Row icon="code" title={licences.title} subtitle={licences.open} onPress={() => router.push(routes.licenses())} /></Card>
    </>
  );
}

const offered = Object.keys(languages) as Language[];
export function LanguageChoice() {
  const language = useLanguage(), { language: t } = useText().settings;
  return (
    <>
      <Choice title={t.choose} detail={t.line} value={language} onChange={changeLanguage} options={offered.map((code) => [code, languages[code].name] as const)} />
      {!languages[language].whole && <Notice>{t.partial}</Notice>}
    </>
  );
}

export function Pending() {
  return <Card><Outbox /></Card>;
}

export function Account() {
  const session = useSession(), router = useRouter(), { demo } = useSocialStatus();
  const ownerId = useSocialSelector((s) => s.ownerId), waiting = useSocialSelector((s) => s.outbox.length);
  const [busy, setBusy] = useState(false), { account: t } = useText();
  async function leave() {
    const accepted = demo || (await confirm({
      title: t.logOutAsk,
      body: waiting ? t.logOutWaiting(waiting) : t.logOutLine,
      action: t.logOut,
    }));
    if (!accepted) return;
    setBusy(true);
    const result = await session.logOut();
    setBusy(false);
    if (result.ok) router.replace("/");
    else toast.error(result.error.message);
  }
  return (
    <>
      {demo && <Notice>{t.demo}</Notice>}
      <Card style={{ padding: 8 }}>
        <Row icon="edit" title={t.profile} subtitle={t.profileLine} onPress={() => router.push(routes.editProfile())} />
        {!demo && <Row icon="key" title={t.password} subtitle={t.passwordLine} onPress={() => router.push("/forgot-password")} />}
        {canConfigureBots(ownerId, demo) && <Row icon="bot" title={t.bots} subtitle={t.botsLine} onPress={() => router.push("/bots")} />}
        <Row icon="archive" title={t.data} subtitle={t.dataLine} onPress={() => router.push(routes.export())} />
        <Row icon="wand" title={t.lab} subtitle={t.labLine} onPress={() => router.push(routes.lab())} />
      </Card>
      <Button full variant="glass" icon="logout" loading={busy} onPress={() => void leave()}>{demo ? t.leaveDemo : t.logOut}</Button>
      {!demo && <DeleteAccount key={ownerId} />}
      <T variant="caption" tone="faint" align="center">{t.version}</T>
    </>
  );
}
