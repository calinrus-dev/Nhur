import { resolveContextTheme } from './context-theme';
import { VisualMode } from './tokens';
it('inherits only supplied values and gives channel overrides precedence', () => {
  expect(
    resolveContextTheme([
      { accent: 'cyan', visualMode: VisualMode.Immersive },
      { accent: 'rose' },
      {},
    ]),
  ).toMatchObject({ accent: 'rose', visualMode: VisualMode.Immersive });
});
it('accessibility suppresses effects independently of context and subscription', () => {
  expect(
    resolveContextTheme([{ visualMode: VisualMode.Immersive }], true),
  ).toMatchObject({ visualMode: VisualMode.Reduced, glow: 0 });
});
