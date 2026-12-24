import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useDerivedValue, withSpring } from "react-native-reanimated";
import { countVotes, isRightAnswer, type BlockVote, type PollQuestion } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useOwnerId } from "@/data/social/selectors";
import { Button, haptics, Icon, Press, springs, T, toast, useTheme } from "@/ui";

const letters = "ABCDEFGHIJ";

/** Poll or quiz question. The vote is saved with its Entry; without one, as in the editor, it is only a preview. */
export function QuestionBlock({ question, blockId, entryId, flat = false }: { question: PollQuestion; blockId: string; entryId?: string; flat?: boolean }) {
  const theme = useTheme(), ownerId = useOwnerId();
  const { mutate } = useSocialActions();
  const saved = useSocialSelector((s) => (entryId ? (s.votes ?? []).filter((vote) => vote.entryId === entryId && vote.blockId === blockId) : []));
  const [preview, setPreview] = useState<BlockVote | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [changing, setChanging] = useState(false);
  const [sending, setSending] = useState(false);
  const votes = entryId ? saved : preview ? [preview] : [];
  const mine = votes.find((vote) => vote.userId === ownerId);
  const quiz = question.kind === "quiz", answered = !!mine && !changing;
  const counts = countVotes(question.options.length, votes);
  const right = !!mine && quiz && isRightAnswer(question, mine.choices);

  async function send(choices: number[]) {
    if (sending) return;
    const vote: BlockVote = { entryId: entryId ?? "", blockId, userId: ownerId, choices, votedAt: new Date().toISOString() };
    if (entryId) {
      setSending(true);
      const result = await mutate({ type: "vote", entryId, blockId, choices, at: vote.votedAt });
      setSending(false);
      if (!result.ok) return toast.error(result.error.message);
    } else setPreview(vote);
    setPicked([]);
    setChanging(false);
    if (quiz && !isRightAnswer(question, choices)) haptics.warning();
    else haptics.success();
  }
  const press = (index: number) => {
    if (!question.multiple) return void send([index]);
    setPicked((current) => (current.includes(index) ? current.filter((item) => item !== index) : [...current, index]));
  };
  return (
    <View style={flat ? { gap: 12 } : [s.box, { borderRadius: theme.radius.lg, borderColor: theme.line, backgroundColor: theme.glassFill }]}>
      <View style={{ gap: 5 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name={quiz ? "quiz" : "poll"} size={15} color={theme.accentInk} />
          <T variant="caption" weight="medium" tone="accent">{quiz ? "Pregunta" : "Encuesta"}</T>
          {question.multiple && <T variant="caption" tone="faint">· Elige varias</T>}
        </View>
        {!!question.question && <T variant="subheading">{question.question}</T>}
      </View>
      <View style={{ gap: 8 }}>
        {question.options.map((option, index) => {
          const chosen = answered ? mine.choices.includes(index) : picked.includes(index);
          return (
            <Option
              key={index}
              letter={letters[index]}
              text={option}
              chosen={chosen}
              multiple={question.multiple}
              ratio={answered && !quiz ? counts[index] / Math.max(1, votes.length) : 0}
              votes={answered && !quiz ? counts[index] : null}
              verdict={answered && quiz ? (question.answers.includes(index) ? "right" : chosen ? "wrong" : null) : null}
              disabled={answered || sending}
              onPress={() => press(index)}
            />
          );
        })}
      </View>
      {answered && quiz && (
        <Animated.View
          entering={theme.motion ? FadeInDown.springify().damping(22).stiffness(240) : undefined}
          accessibilityLiveRegion="polite"
          style={{ flexDirection: "row", gap: 10, padding: 13, borderRadius: theme.radius.md, backgroundColor: withAlpha(right ? theme.success : theme.danger, 0.12) }}
        >
          <Icon name={right ? "circleCheck" : "info"} size={18} color={right ? theme.success : theme.danger} />
          <View style={{ flex: 1, gap: 3 }}>
            <T variant="label" tone={right ? "success" : "danger"}>{right ? "¡Correcto!" : "No era esa"}</T>
            {!!question.explanation && <T variant="callout">{question.explanation}</T>}
          </View>
        </Animated.View>
      )}
      {!answered && question.multiple && (
        <Button size="sm" loading={sending} disabled={!picked.length} onPress={() => void send(picked)}>{quiz ? "Comprobar" : "Votar"}</Button>
      )}
      {!quiz && (
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 24 }}>
          <T variant="caption" tone="muted" style={{ flex: 1 }}>
            {votes.length === 0 ? "Sé la primera persona en votar" : `${votes.length.toLocaleString("es-ES")} ${votes.length === 1 ? "voto" : "votos"}`}
          </T>
          {answered ? (
            <Press label="Cambiar mi voto" haptic="select" hitSlop={12} onPress={() => setChanging(true)}><T variant="caption" weight="semibold" tone="accent">Cambiar voto</T></Press>
          ) : changing ? (
            <Press label="Dejar mi voto como estaba" haptic="select" hitSlop={12} onPress={() => { setChanging(false); setPicked([]); }}><T variant="caption" weight="semibold" tone="accent">Cancelar</T></Press>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Option({ letter, text, chosen, multiple, ratio, votes, verdict, disabled, onPress }: {
  letter: string;
  text: string;
  chosen: boolean;
  multiple: boolean;
  ratio: number;
  votes: number | null;
  verdict: "right" | "wrong" | null;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const fill = useDerivedValue(() => withSpring(ratio, springs.smooth));
  const bar = useAnimatedStyle(() => ({ width: `${Math.max(0, fill.get()) * 100}%` }));
  const percent = Math.round(ratio * 100);
  const ink = verdict === "right" ? theme.success : verdict === "wrong" ? theme.danger : chosen ? theme.accent : null;
  return (
    // `Press` fades what is disabled, and an answered option has to stay readable.
    <Press
      role={multiple ? "checkbox" : "radio"}
      selected={chosen}
      haptic={disabled ? false : "select"}
      pressScale={disabled ? 1 : 0.985}
      label={[text, votes === null ? "" : `${percent} %`, verdict === "right" ? "Respuesta correcta" : verdict === "wrong" ? "Tu respuesta, incorrecta" : ""].filter(Boolean).join(". ")}
      onPress={disabled ? undefined : onPress}
      style={[s.option, { borderRadius: theme.radius.md, borderColor: ink ? withAlpha(ink, 0.65) : theme.line, backgroundColor: ink ? withAlpha(ink, 0.1) : withAlpha(theme.canvas, 0.34) }]}
    >
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: chosen ? theme.washStrong : theme.wash }, bar]} />
      <View style={[s.letter, { borderRadius: multiple ? theme.radius.xs : 14, borderColor: ink ?? theme.lineStrong, backgroundColor: ink && (chosen || verdict) ? withAlpha(ink, 0.3) : "transparent" }]}>
        {verdict || chosen ? (
          <Icon name={verdict === "wrong" ? "close" : "check"} size={15} color={theme.ink} strokeWidth={2.6} />
        ) : (
          <T variant="micro" weight="semibold" tone="muted">{letter}</T>
        )}
      </View>
      <T variant="callout" weight={chosen ? "semibold" : undefined} style={{ flex: 1 }}>{text}</T>
      {votes !== null && <T variant="label" weight="semibold" tone={chosen ? "accent" : "muted"}>{percent} %</T>}
    </Press>
  );
}
const s = StyleSheet.create({
  box: { padding: 16, gap: 14, borderWidth: 1, borderCurve: "continuous" },
  option: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderCurve: "continuous", overflow: "hidden" },
  letter: { width: 28, height: 28, alignItems: "center", justifyContent: "center", borderWidth: 1 },
});
