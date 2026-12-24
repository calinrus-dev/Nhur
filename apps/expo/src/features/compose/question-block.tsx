import { View } from "react-native";
import type { Block } from "@nhur/domain";
import { isQuiz } from "@nhur/blocks";
import { withAlpha } from "@nhur/ui";
import { Button, Icon, IconButton, Press, Switch, T, useTheme } from "@/ui";
import { useCompose, useComposer } from "./composer";
import { createBlock, textOf } from "./document";
import { PageInput } from "./page-input";
import { usePlainText } from "./written-blocks";

const LIMIT = 10;
/** Poll, or quiz question when the block keeps its right answers. */
export function QuestionEditor({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), plain = usePlainText(), heading = usePlainText(18, "semibold");
  const { id, props } = block, quiz = isQuiz(block);
  const options = props.options as string[], answers = quiz ? (props.answers as number[]) : [];
  // The title of a poll already asks, so repeating it here is optional.
  const titled = useCompose((s) => s.draft.format === "poll" && !!s.title.trim());
  const last = useCompose((s) => quiz && s.order.findLast((item) => isQuiz(s.blocks[item])) === id);
  const number = useCompose((s) => (quiz ? s.order.filter((item) => isQuiz(s.blocks[item])).indexOf(id) + 1 : 0));
  const write = (index: number, text: string) => composer.patch(id, { options: options.map((option, at) => (at === index ? text : option)) }, `option:${id}:${index}`);
  const add = () => {
    if (options.length >= LIMIT) return;
    composer.patch(id, { options: [...options, ""] });
    composer.focus(`${id}:${options.length}`);
  };
  const drop = (index: number) => {
    if (options.length <= 2) return;
    composer.patch(id, {
      options: options.filter((_, at) => at !== index),
      ...(quiz ? { answers: answers.filter((answer) => answer !== index).map((answer) => (answer > index ? answer - 1 : answer)) } : {}),
    });
    composer.focus(`${id}:${Math.max(0, index - 1)}`, options[Math.max(0, index - 1)].length);
  };
  const mark = (index: number) =>
    composer.patch(id, {
      answers: answers.includes(index) ? answers.filter((answer) => answer !== index) : props.multiple ? [...answers, index].sort((a, b) => a - b) : [index],
    });
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 12, padding: 16, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name={quiz ? "quiz" : "poll"} size={15} color={theme.accentInk} />
          <T variant="caption" weight="medium" tone="accent">{quiz ? `Pregunta ${number}` : "Encuesta"}</T>
        </View>
        <PageInput
          field={`${id}:question`}
          block={id}
          label="Pregunta"
          placeholder={quiz ? "¿Qué quieres preguntar?" : titled ? "Añade un detalle, si hace falta" : "¿Qué quieres saber?"}
          value={textOf(props.question)}
          maxLength={240}
          textStyle={heading}
          onChangeText={(question) => composer.patch(id, { question }, `question:${id}`)}
          onEnter={() => composer.focus(`${id}:0`, options[0].length)}
        />
        {quiz && <T variant="caption" tone="muted">{props.multiple ? "Marca todas las respuestas correctas." : "Marca la respuesta correcta."}</T>}
        <View style={{ gap: 8 }}>
          {options.map((option, index) => {
            const right = answers.includes(index);
            return (
              <View key={index} style={{ flexDirection: "row", alignItems: "center", minHeight: 50, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: right ? withAlpha(theme.success, 0.65) : theme.line, backgroundColor: right ? withAlpha(theme.success, 0.1) : withAlpha(theme.canvas, 0.34) }}>
                {quiz ? (
                  <Press
                    role={props.multiple ? "checkbox" : "radio"}
                    selected={right}
                    label={`Respuesta ${index + 1} correcta`}
                    haptic="select"
                    onPress={() => mark(index)}
                    style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
                  >
                    <View style={{ width: 26, height: 26, borderRadius: props.multiple ? theme.radius.xs : 13, borderWidth: 1.5, alignItems: "center", justifyContent: "center", borderColor: right ? theme.success : theme.lineStrong, backgroundColor: right ? withAlpha(theme.success, 0.3) : "transparent" }}>
                      {right && <Icon name="check" size={15} color={theme.ink} strokeWidth={3} />}
                    </View>
                  </Press>
                ) : (
                  <View style={{ width: 44, alignItems: "center" }}><T variant="label" tone="faint">{index + 1}</T></View>
                )}
                <PageInput
                  field={`${id}:${index}`}
                  block={id}
                  label={`Respuesta ${index + 1}`}
                  placeholder={`Respuesta ${index + 1}`}
                  value={option}
                  maxLength={100}
                  textStyle={plain}
                  style={{ flex: 1, paddingVertical: 12 }}
                  onChangeText={(text) => write(index, text.replace(/\n/g, " "))}
                  onEnter={() => (index === options.length - 1 ? add() : composer.focus(`${id}:${index + 1}`, options[index + 1].length))}
                  onEraseStart={() => !option && drop(index)}
                />
                {options.length > 2 && <IconButton icon="close" size="sm" label={`Quitar la respuesta ${index + 1}`} color={theme.inkFaint} onPress={() => drop(index)} style={{ marginRight: 5 }} />}
              </View>
            );
          })}
        </View>
        {options.length < LIMIT && <Button size="sm" variant="ghost" icon="plus" onPress={add}>Añadir respuesta</Button>}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
          <T variant="callout" style={{ flex: 1 }}>{quiz ? "Varias respuestas correctas" : "Se pueden elegir varias"}</T>
          <Switch
            label={quiz ? "Varias respuestas correctas" : "Se pueden elegir varias"}
            value={props.multiple === true}
            onChange={(multiple) => composer.patch(id, { multiple, ...(quiz && !multiple ? { answers: answers.slice(0, 1) } : {}) })}
          />
        </View>
        {quiz && (
          <PageInput
            field={`${id}:explanation`}
            block={id}
            label="Explicación"
            placeholder="Explica la respuesta. Se verá al contestar."
            value={textOf(props.explanation)}
            maxLength={500}
            textStyle={{ ...plain, color: theme.inkMuted }}
            style={{ paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.line }}
            onChangeText={(explanation) => composer.patch(id, { explanation }, `explanation:${id}`)}
          />
        )}
      </View>
      {last && <Button variant="glass" icon="plus" onPress={() => composer.insertAfter(id, [createBlock("quiz")])}>Otra pregunta</Button>}
    </View>
  );
}
