const routes = {
  space: ["space", "space"],
  channel: ["channel", "channel"],
} as const;

export type ShareableResource = keyof typeof routes;

export function resourceLink(resource: ShareableResource, id: string, origin?: string) {
  const [route, parameter] = routes[resource];
  const path = `${route}?${parameter}=${encodeURIComponent(id)}`;
  return origin ? new URL(`/${path}`, origin).href : `nhur://${path}`;
}

export function catalogDestination(resource: unknown, id: unknown) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,96}$/.test(id)) return undefined;
  if (resource === "space") return { pathname: "/space" as const, params: { space: id } };
  if (resource === "channel") return { pathname: "/channel" as const, params: { channel: id } };
  return undefined;
}
