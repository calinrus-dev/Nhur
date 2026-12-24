import { socialTextParts } from "./social-text-parts";

function linksOf(value: string, autoLink = true) {
  const parts = socialTextParts(value, autoLink);
  expect(parts.map(({ text }) => text).join("")).toBe(value);
  return parts.filter(({ kind }) => kind !== "text");
}

test("understands Unicode mentions and hashtags without recognizing email or empty tokens", () => {
  expect(linksOf("Hola, @Iñaki, #música y #cafe\u0301. hola@ejemplo.es, @ y #")).toMatchObject([
    { kind: "mention", text: "@Iñaki" },
    { kind: "hashtag", text: "#música" },
    { kind: "hashtag", text: "#cafe\u0301" },
  ]);
});

test("keeps URL query and fragment in the link and punctuation in the message", () => {
  expect(linksOf("(https://ejemplo.es/Género_(arte)?x=%23y#anime). www.ejemplo.es/inicio, #luego")).toMatchObject([
    {
      kind: "external",
      text: "https://ejemplo.es/Género_(arte)?x=%23y#anime",
      href: "https://ejemplo.es/G%C3%A9nero_(arte)?x=%23y#anime",
    },
    { kind: "external", text: "www.ejemplo.es/inicio", href: "https://www.ejemplo.es/inicio" },
    { kind: "hashtag", text: "#luego" },
  ]);
  expect(linksOf("https://ejemplo.es/#arte @Luna", false)).toMatchObject([
    { kind: "mention", text: "@Luna" },
  ]);
});

test("routes only the published Nhur resource links", () => {
  expect(linksOf("nhur://space?space=pixel nhur://channel?channel=pixel-plaza")).toMatchObject([
    { kind: "catalog", href: { pathname: "/space", params: { space: "pixel" } } },
    { kind: "catalog", href: { pathname: "/channel", params: { channel: "pixel-plaza" } } },
  ]);
  expect(linksOf("nhur://wallet nhur://space?space=pixel&space=otro nhur://channel/otro?channel=pixel #arte")).toMatchObject([
    { kind: "hashtag", text: "#arte" },
  ]);
});

test("leaves arbitrary protocols, credentials and malformed destinations as text", () => {
  expect(linksOf("data:text/html,test file:///tmp/foto javascript:https://ejemplo.es https://user:password@ejemplo.es https:///otro https://ejemplo.es\\ruta https://.")).toEqual([]);
});
