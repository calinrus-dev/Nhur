/**
 * Ambient module declarations for CSS imports (Expo SDK 57 supports
 * importing CSS files; this teaches TypeScript about them).
 */

declare module '*.css';

declare module '*.module.css' {
  const classes: { readonly [key: string]: string };
  export default classes;
}
