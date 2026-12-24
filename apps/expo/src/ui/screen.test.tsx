import type { ReactNode } from "react";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { BlurTargetView, BlurView } from "expo-blur";
import { emptySocialState, type SocialState } from "@nhur/domain";
import { Dim, Glass } from "./glass";
import { Screen } from "./screen";

const mockState = emptySocialState("me");
jest.mock("react-native/Libraries/Utilities/Platform", () => ({
  __esModule: true,
  default: { OS: "android", Version: 36, constants: {}, isTesting: true, select: (from: Record<string, unknown>) => from.android ?? from.native ?? from.default },
}));
jest.mock("react-native-worklets", () => jest.requireActual("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => jest.requireActual("react-native-reanimated/mock"));
jest.mock("expo-blur", () => ({ BlurView: () => null, BlurTargetView: ({ children }: { children: ReactNode }) => children }));
jest.mock("expo-router", () => ({ useFocusEffect: jest.requireActual<typeof import("react")>("react").useEffect, useIsFocused: () => true, useRouter: () => ({}) }));
jest.mock("expo-router/head", () => () => null);
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock("@/hooks/use-device-prefs", () => ({ useDevicePrefs: () => null, useDevicePrefsReady: () => true }));
jest.mock("@/features/social/social-context", () => ({ useSocialSelector: (read: (state: SocialState) => unknown) => read(mockState) }));
jest.mock("./icon", () => ({ Icon: () => null }));
jest.mock("./backdrop", () => ({ Backdrop: () => null, BackdropPlayback: ({ children }: { children: ReactNode }) => children }));

const targetsAround = (node: ReactTestInstance) => {
  const refs: unknown[] = [];
  for (let parent = node.parent; parent; parent = parent.parent) if (parent.type === BlurTargetView) refs.push(parent.props.ref);
  return refs;
};

test("glass never blurs the content it is part of", async () => {
  let shown!: ReactTestRenderer;
  await act(async () => {
    shown = create(
      <>
        <Screen title="Perfil" header={<Glass overlay />} footer={<Glass overlay />}>
          <Glass overlay />
          <Dim />
        </Screen>
        <Glass overlay />
      </>,
    );
  });
  const screen = shown.root.findByType(BlurTargetView).props.ref, blurs = shown.root.findAllByType(BlurView);
  // The two bars and the floating layer keep blurring the screen.
  expect(blurs.map((blur) => blur.props.blurTarget)).toEqual([screen, screen, screen]);
  for (const blur of blurs) expect(targetsAround(blur)).not.toContain(blur.props.blurTarget);
});
