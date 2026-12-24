/** Bundled pictures, addressed as `asset:<name>` from any `PictureRef`. */
export const bundledPictures = {
  pixel: require("@/assets/covers/pixel.webp"),
  role: require("@/assets/covers/role.webp"),
  world: require("@/assets/covers/observatory.webp"),
  dragon: require("@/assets/covers/dragon.webp"),
  valley: require("@/assets/covers/valley.webp"),
  planet: require("@/assets/covers/planet.webp"),
} as const satisfies Record<string, number>;
export type BundledPicture = keyof typeof bundledPictures;
