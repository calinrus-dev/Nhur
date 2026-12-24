import { Fragment } from "react";
import { Text, type TextProps } from "react-native";
import { Link, type Href } from "expo-router";
import { socialTextParts } from "@/components/social-text-parts";
import { useTheme } from "@/ui";

/** Text with its mentions, tags and addresses turned into links. With `href`, all of it leads there. */
export function InlineText({ children, color, href, ...props }: Omit<TextProps, "children"> & { children: string; color?: string; href?: Href }) {
  const theme = useTheme();
  const link = { color: color ?? theme.accentInk };
  if (href) {
    const web = typeof href === "string" && href.startsWith("https:");
    return (
      <Link push={!web} href={href} {...(web && { target: "_blank", rel: "noopener noreferrer" })} style={[link, web && { textDecorationLine: "underline" }, props.style]}>
        {children}
      </Link>
    );
  }
  return (
    <Text {...props}>
      {socialTextParts(children, true).map((part) =>
        part.kind === "text" ? (
          <Fragment key={part.offset}>{part.text}</Fragment>
        ) : part.kind === "external" ? (
          <Link key={part.offset} href={part.href as `http${string}`} target="_blank" rel="noopener noreferrer" style={[link, { textDecorationLine: "underline" }]}>
            {part.text}
          </Link>
        ) : (
          <Link key={part.offset} push href={part.kind === "catalog" ? part.href : { pathname: "/search", params: { q: part.text } }} style={link}>
            {part.text}
          </Link>
        ),
      )}
    </Text>
  );
}
