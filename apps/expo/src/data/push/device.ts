import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";

/** Expo delivers the notices of the project a build belongs to. Without one there is nobody to deliver them: docs/PUSH.md */
export const canPush = !!Constants.expoConfig?.extra?.eas?.projectId;

/** `denied` only changes in the settings of the phone. */
export type PushPermission = "granted" | "unasked" | "denied";
const permission = ({ granted, canAskAgain }: Notifications.NotificationPermissionsStatus): PushPermission =>
  granted ? "granted" : canAskAgain ? "unasked" : "denied";
export const readPermission = async () => permission(await Notifications.getPermissionsAsync());
/** The system asks very few times in a lifetime, so the person has to have said yes here before. */
export async function askPermission() {
  // Android does not ask until there is a channel. Its name is the one people read in the settings of the phone.
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("people", { name: "Cuando te hablan", importance: Notifications.AndroidImportance.HIGH });
  return permission(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } }));
}
/** Address of this installation of the app. */
export const deviceToken = async () => (await Notifications.getExpoPushTokenAsync()).data;

/** What the person touched to come in. It waits here until `forgetTouched`, also while the app starts. */
export const useTouched = (): unknown => Notifications.useLastNotificationResponse()?.notification.request.content.data;
export const forgetTouched = () => Notifications.clearLastNotificationResponse();

/** Takes away what the phone still shows about a conversation. */
export async function clearNotices(id: string) {
  if (!canPush) return;
  // iOS gives the data back. Android, only a name with the tag it was shown under.
  const tag = `tag=${encodeURIComponent(id)}&`;
  for (const { request } of await Notifications.getPresentedNotificationsAsync())
    if (request.content.data?.id === id || request.identifier.includes(tag)) await Notifications.dismissNotificationAsync(request.identifier);
}
export const clearAllNotices = () => Notifications.dismissAllNotificationsAsync();
