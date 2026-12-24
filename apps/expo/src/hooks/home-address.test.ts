import type { Href } from "expo-router";
import { mainHref } from "./home-address";

const mine = (space: string) => space === "mine";
it("takes the links of a Space of this person to Home", () => {
  expect(mainHref("/space?space=mine" as Href, mine)).toBe("/global?space=mine");
  expect(mainHref("/channels?space=mine" as Href, mine)).toBe("/global?space=mine&part=channels");
  expect(mainHref({ pathname: "/wiki", params: { space: "mine", view: "masks" } } as Href, mine)).toBe("/global?space=mine&part=wiki&view=masks");
  expect(mainHref("/space-members?space=mine" as Href, mine)).toBe("/global?space=mine&part=members");
});
it("opens on top what is not a destination", () => {
  for (const href of ["/space?space=other", "/wiki?space=mine&category=c", "/chat?id=c", "/spaces", "/chats?open=c", "/entry?id=e"]) expect(mainHref(href as Href, mine)).toBeNull();
});
it("knows the five destinations and where discovering went", () => {
  for (const href of ["/global", "/explore", "/chats", "/notifications", "/profile?space=mine"]) expect(mainHref(href as Href, mine)).toBe(href);
  expect(mainHref("/spaces?view=discover" as Href, mine)).toBe("/explore");
});
