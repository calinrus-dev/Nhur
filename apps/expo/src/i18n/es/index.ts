import { account } from "./account";
import { kit, time } from "./kit";
import { notices } from "./notices";
import { settings } from "./settings";
import { shell } from "./shell";

export const es = { kit, time, settings, account, notices, shell };
/** Every language has the same texts. A missing one does not compile. */
export type Catalog = typeof es;
