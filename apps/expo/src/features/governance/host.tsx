import { MeasureHost } from "./measure-sheet";
import { MyMeasureHost } from "./my-measures";
import { PersonFileHost } from "./person-file";
import { RuleChangesHost } from "./rules";

/** Sheets of this area. Mounted once in the root layout. */
export function GovernanceHost() {
  return (
    <>
      <PersonFileHost />
      <MeasureHost />
      <MyMeasureHost />
      <RuleChangesHost />
    </>
  );
}
