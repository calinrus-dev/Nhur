import { useRef } from "react";
import { Platform, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { useTheme } from "@/ui";
import { useComposer, type Target } from "./composer";

const web = Platform.OS === "web";
export interface Run { text: string; style: TextStyle }
export interface Caret { start: number; end: number }
export interface PageInputProps extends Pick<TextInputProps, "placeholder" | "maxLength" | "autoCapitalize" | "autoCorrect" | "keyboardType" | "inputMode" | "spellCheck"> {
  /** Identifies the field, so the cursor can be sent to it. */
  field: string;
  /** Block that becomes active with it. Null for the title. */
  block: string | null;
  /** Text whose format the bar changes while the cursor is here. */
  target?: Target;
  label: string;
  value: string;
  /** The same text cut by format. */
  runs?: Run[];
  textStyle: TextStyle;
  style?: StyleProp<ViewStyle>;
  onChangeText: (text: string) => void;
  /** Without it, Enter writes a new line. */
  onEnter?: (caret: Caret) => void;
  /** Delete with the cursor at the very start. */
  onEraseStart?: () => void;
  onBlur?: () => void;
  /** Where the arrows lead from its first or last position. The next field of the page if it is missing. */
  onLeave?: (by: 1 | -1) => void;
}

/** Text that is written on the page itself: it has no box and grows with its content. */
export function PageInput({ field, block, target, label, value, runs, textStyle, style, onChangeText, onEnter, onEraseStart, onBlur, onLeave, ...input }: PageInputProps) {
  const theme = useTheme(), composer = useComposer();
  const caret = useRef<Caret>({ start: 0, end: 0 });
  const leave = onLeave ?? ((by: 1 | -1) => composer.step(field, by));
  const formatted = !!runs && runs.length > 0 && value.length > 0;
  const common: TextInputProps = {
    ...input,
    multiline: true,
    accessibilityLabel: label,
    placeholderTextColor: theme.inkFaint,
    selectionColor: theme.accent,
    keyboardAppearance: theme.scheme,
    onChangeText: (text) => onChangeText(text),
    onFocus: () => composer.enterField(block, target ?? null),
    onBlur,
    onSelectionChange: ({ nativeEvent: { selection } }) => {
      caret.current = selection;
      const now = composer.getState().selection;
      if (target && (now.start !== selection.start || now.end !== selection.end)) composer.setState({ selection });
    },
    onKeyPress: (event) => {
      const { key } = event.nativeEvent;
      if (web) {
        const native = event.nativeEvent as unknown as KeyboardEvent;
        const node = event.target as unknown as HTMLTextAreaElement;
        if (native.isComposing || native.keyCode === 229) return;
        const { selectionStart: start, selectionEnd: end } = node;
        if (key === "Enter" && onEnter && !native.shiftKey) {
          event.preventDefault();
          onEnter({ start, end });
        } else if (key === "Backspace" && onEraseStart && !start && !end) {
          event.preventDefault();
          onEraseStart();
        } else if (key === "ArrowUp" && !end && !native.shiftKey) {
          event.preventDefault();
          leave(-1);
        } else if (key === "ArrowDown" && start === value.length && !native.shiftKey) {
          event.preventDefault();
          leave(1);
        }
      } else if (key === "Backspace" && onEraseStart && (!value || (!caret.current.start && !caret.current.end))) onEraseStart();
    },
  };
  if (!web)
    return (
      <View style={style}>
        <TextInput
          {...common}
          ref={(node) => composer.register(field, node)}
          submitBehavior={onEnter ? "submit" : "newline"}
          onSubmitEditing={onEnter && (() => onEnter(caret.current))}
          scrollEnabled={false}
          // Nested text is the only way to show formats while writing, and it cannot be mixed with `value`.
          value={value ? undefined : ""}
          style={[s.native, textStyle]}
        >
          {value ? formatted ? runs.map((run, index) => <Text key={index} style={run.style}>{run.text}</Text>) : <Text>{value}</Text> : null}
        </TextInput>
      </View>
    );
  return (
    <View style={style}>
      {/* The margins of `style` stay outside, so both copies of the text share one origin. */}
      <View>
        {/* The outline goes in the element itself: the general style of the page would draw a box around the text. */}
        {/* A text area has one format and does not grow. This copy under it gives the height and shows the formats. */}
        <Text aria-hidden style={[textStyle, s.mirror, !formatted && s.hidden]}>
          {formatted ? runs.map((run, index) => <Text key={index} style={run.style}>{run.text}</Text>) : value || input.placeholder}
          {"\u200b"}
        </Text>
        <TextInput
          {...common}
          ref={(node) => composer.register(field, node)}
          value={value}
          style={[textStyle, s.area, { caretColor: theme.accentInk, outlineStyle: "none" } as object, formatted && s.clear]}
        />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  native: { padding: 0, margin: 0, textAlignVertical: "top" },
  mirror: { width: "100%", userSelect: "none", pointerEvents: "none", ...({ whiteSpace: "pre-wrap", overflowWrap: "break-word" } as object) },
  hidden: { opacity: 0 },
  area: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", padding: 0, ...({ overflow: "hidden", overflowWrap: "break-word", resize: "none" } as object) },
  clear: { color: "transparent" },
});
