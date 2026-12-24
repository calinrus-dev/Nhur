import { Text, type TextProps } from "react-native";
import { memberView, type Mentionable } from "@nhur/domain";
import { InlineText } from "@/blocks/renderer/inline-text";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { useFonts, useTheme } from "@/ui";
import type { CommentPlace } from "./comment-composer";
import { useContentQuery } from "./derived";

/** People who can be named here: whoever has already written first, then the known members of the Space. */
export const usePeopleHere = ({ target, targetId, spaceId }: CommentPlace): Mentionable[] =>
  useContentQuery(
    `people:${target}:${targetId}:${spaceId}`,
    (s) => [s.comments, s.spaceProfiles, s.blocked, s.profile, s.entries, s.wikiPages],
    (s) => {
      const found = new Set<string>();
      for (const item of s.comments ?? []) if (item.target === target && item.targetId === targetId && !item.deletedAt) found.add(item.authorId);
      const author = target === "entry" ? s.entries.find((item) => item.id === targetId)?.authorId : target === "wiki" ? s.wikiPages?.find((item) => item.id === targetId)?.authorId : targetId;
      if (author) found.add(author);
      for (const profile of s.spaceProfiles ?? []) if (profile.spaceId === spaceId) found.add(profile.userId);
      return [...found].filter((id) => !s.blocked.includes(id)).map((userId) => ({ userId, name: memberView(s, userId, spaceId).name }));
    },
  );

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Text of a comment. The names of people who are here open their card. */
export function CommentText({ children, people, spaceId, ...props }: Omit<TextProps, "children"> & { children: string; people: Mentionable[]; spaceId: string | null }) {
  const theme = useTheme(), fonts = useFonts();
  if (!people.length || !children.includes("@")) return <InlineText {...props}>{children}</InlineText>;
  const names = people.map((person) => literal(person.name)).sort((a, b) => b.length - a.length).join("|");
  const strong = fonts.semibold ? { fontFamily: fonts.semibold } : { fontWeight: "600" as const };
  return (
    <Text {...props}>
      {children.split(new RegExp(`(@(?:${names})(?![\\p{L}\\p{N}_]))`, "giu")).map((part, index) => {
        // The split leaves what it matched in the odd places.
        const person = index % 2 ? people.find((item) => item.name.toLocaleLowerCase("es") === part.slice(1).toLocaleLowerCase("es")) : undefined;
        return person ? (
          <Text key={index} accessibilityRole="button" onPress={() => openMemberSheet(person.userId, spaceId)} style={[strong, { color: theme.accentInk }]}>{part}</Text>
        ) : (
          <InlineText key={index}>{part}</InlineText>
        );
      })}
    </Text>
  );
}
