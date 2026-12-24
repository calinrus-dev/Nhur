import { catalogDestination, resourceLink } from "./content-links";

test("lands on the existing catalog routes on web and native", () => {
  expect(resourceLink("space", "role", "https://nhur.example")).toBe("https://nhur.example/space?space=role");
  expect(resourceLink("channel", "pixel-plaza")).toBe("nhur://channel?channel=pixel-plaza");
});

test("login return accepts only catalog IDs and fixed routes", () => {
  expect(catalogDestination("space", "pixel")).toEqual({ pathname: "/space", params: { space: "pixel" } });
  expect(catalogDestination("channel", ["pixel-plaza", "otro"])).toBeUndefined();
  expect(catalogDestination("https://example.org", "pixel")).toBeUndefined();
  expect(catalogDestination("channel", "pixel?next=/wallet")).toBeUndefined();
});

test("encodes the ID without adding parameters or fragments", () => {
  const id = "música?space=otro&privado=1#Capítulo";
  const destination = new URL(resourceLink("channel", id, "http://localhost:8081"));
  expect(destination.pathname).toBe("/channel");
  expect([...destination.searchParams]).toEqual([["channel", id]]);
  expect(destination.hash).toBe("");
});
