import { StyleSheet, View } from "react-native";
import type { Cosmetics, MemberView } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { previewCompany as company } from "@/data/social/demo/wallet";
import { Bubble, bubbleLook } from "@/features/chat/bubble";
import { AuthorEdge, LivingCover } from "@/features/content/living-cover";
import { AuraLayer, DressedAvatar } from "@/features/profile/look";
import { Avatar, Badge, Glass, gradient, MemberName, T, useTheme } from "@/ui";
import { planInfo, type Plan } from "./plans";

/** Sample message wearing a collection bubble, or the one of the theme without it. It is the same bubble as in the chat. */
export function BubblePreview({ skinId, plan, children, mine = true }: { skinId?: string; plan?: Plan; children: string; mine?: boolean }) {
  const theme = useTheme(), look = bubbleLook(theme, mine, { skinId, plan });
  return (
    <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "92%" }}>
      <Bubble mine={mine} first last look={look}>
        <T variant="callout" color={look.ink}>{children}</T>
      </Bubble>
    </View>
  );
}

/** Lit pedestal in the colour of a collection piece. */
export const pieceLight = (color: string, strength = 1) =>
  gradient(`radial-gradient(circle at 50% 0%, ${withAlpha(color, 0.42 * strength)} 0%, ${withAlpha(color, 0.12 * strength)} 45%, ${withAlpha(color, 0)} 75%)`);

/** Someone dressed for a preview: the own account with another plan or another look. */
export type Model = Pick<MemberView, "name" | "avatar" | "cover" | "plan" | "cosmetics">;
export const dressed = (member: MemberView, plan: Plan, cosmetics: Cosmetics | undefined): Model => ({ ...member, plan, cosmetics });

const STAGE = 208;
/** Top of the profile as other people find it. */
export function ProfilePreview({ model }: { model: Model }) {
  const theme = useTheme(), { cosmetics, plan } = model;
  return (
    <View accessible accessibilityLabel={`Perfil de ${model.name}, plan ${planInfo[plan].name}`} style={{ height: STAGE, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", backgroundColor: theme.raised }}>
      <LivingCover source={model.cover} alive={plan === "glow_up"} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(theme.raised, 0.1)} 0%, ${withAlpha(theme.raised, 0.7)} 58%, ${theme.raised} 100%)`)]} />
      <AuraLayer aura={cosmetics?.aura} height={STAGE} />
      <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", gap: 20, padding: 22 }}>
        <DressedAvatar member={model} size={84} frame={cosmetics?.frame ?? "none"} halo={plan !== "free"} />
        <View style={{ flex: 1, minWidth: 0, gap: 7 }}>
          <MemberName name={model.name} look={cosmetics?.name} variant="title" live={plan === "glow_up"} />
          <Badge icon={plan === "free" ? "user" : "sparkles"}>{planInfo[plan].name}</Badge>
        </View>
      </View>
      <AuthorEdge plan={plan} radius={theme.radius.lg} />
    </View>
  );
}
/** A turn of a chat, after someone without decoration. */
export function MessagePreview({ model, children = company.answer }: { model: Model; children?: string }) {
  return (
    <Glass solid style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 11 }}>
        <Avatar name={company.before} size={36} />
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="label" weight="semibold">{company.before}</T>
          <BubblePreview mine={false}>{company.question}</BubblePreview>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 11 }}>
        <DressedAvatar member={model} size={36} frame={model.cosmetics?.frame ?? "none"} />
        <View style={{ flex: 1, gap: 4 }}>
          <MemberName name={model.name} look={model.cosmetics?.name} />
          <BubblePreview mine={false} skinId={model.cosmetics?.bubble} plan={model.plan}>{children}</BubblePreview>
        </View>
      </View>
    </Glass>
  );
}
/** The own row between two others in the list of a Space. */
export function ListPreview({ model }: { model: Model }) {
  const theme = useTheme();
  const row = { flexDirection: "row", alignItems: "center", gap: 13, paddingHorizontal: 12, paddingVertical: 8, borderRadius: theme.radius.md } as const;
  const other = (name: string) => (
    <View style={row}>
      <Avatar name={name} size={38} presence="online" />
      <T variant="label" weight="semibold">{name}</T>
    </View>
  );
  return (
    <Glass solid style={{ padding: 6 }}>
      {other(company.before)}
      <View style={row}>
        <DressedAvatar member={model} size={38} frame={model.cosmetics?.frame ?? "none"} />
        <MemberName name={model.name} look={model.cosmetics?.name} style={{ flex: 1 }} />
        {model.plan !== "free" && <Badge icon="sparkles">{planInfo[model.plan].name}</Badge>}
      </View>
      {other(company.after)}
    </Glass>
  );
}
