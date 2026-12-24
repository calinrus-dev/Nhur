import { ConnectivityService } from "./connectivity.service.web";
it("reports browser transport changes and removes subscriptions", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );
  const callbacks = new Map<string, () => void>();
  let online = true;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      get onLine() {
        return online;
      },
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      addEventListener: (name: string, callback: () => void) =>
        callbacks.set(name, callback),
      removeEventListener: (name: string) => callbacks.delete(name),
    },
  });
  try {
    const service = new ConnectivityService(),
      listener = jest.fn(),
      dispose = service.onChange(listener);
    expect(listener).toHaveBeenLastCalledWith(true);
    online = false;
    callbacks.get("offline")!();
    expect(listener).toHaveBeenLastCalledWith(false);
    expect(await service.isOnline()).toBe(false);
    online = true;
    callbacks.get("online")!();
    expect(listener).toHaveBeenLastCalledWith(true);
    dispose();
    expect(callbacks.size).toBe(0);
  } finally {
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (previousNavigator)
      Object.defineProperty(globalThis, "navigator", previousNavigator);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});
