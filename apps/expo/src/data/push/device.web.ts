import type { PushPermission } from "./device";

// The web tells nothing with the tab closed. `canPush` keeps everyone from getting further than here.
export const canPush = false;
export const readPermission = async (): Promise<PushPermission> => "denied";
export const askPermission = readPermission;
export const deviceToken = async (): Promise<string> => { throw new Error("Not available on the web."); };
export const useTouched = (): unknown => undefined;
export const forgetTouched = () => {};
export const clearNotices = async (_id: string) => {};
export const clearAllNotices = async () => {};
