/** Bot configuration is reserved to the owner of Nhur. Anyone may see it in the local demonstration. */
export const canConfigureBots = (ownerId: string, demo: boolean) =>
  demo || (!!process.env.EXPO_PUBLIC_BOT_OWNER_ID && ownerId === process.env.EXPO_PUBLIC_BOT_OWNER_ID);
