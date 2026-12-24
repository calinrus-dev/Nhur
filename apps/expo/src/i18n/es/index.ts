import { account } from "./account";
import { channels } from "./channels";
import { kit, time } from "./kit";
import { members } from "./members";
import { nav } from "./nav";
import { notices } from "./notices";
import { settings } from "./settings";
import { shell } from "./shell";
import { team } from "./team";

export const es = { kit, time, settings, account, channels, members, nav, notices, shell, team };
/** Every language has the same texts. A missing one does not compile. */
export type Catalog = typeof es;
