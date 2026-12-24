import { View } from "react-native";
import { powerGroups, powerPresetOf, powerPresets, type RolePermission } from "@nhur/domain";
import { Row, Switch, T } from "@/ui";
import { Choice } from "./parts";

/** Permissions of a role: a starting point and, below, each one. `granted` are the ones this account can give; without it, all of them. */
export function PowersField({ value, onChange, granted }: { value: readonly RolePermission[]; onChange: (permissions: RolePermission[]) => void; granted?: readonly RolePermission[] }) {
  const can = (id: RolePermission) => !granted || granted.includes(id) || value.includes(id);
  const preset = powerPresetOf(value);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 6 }} accessibilityRole="radiogroup">
        <T variant="label" tone="muted">Empieza por aquí</T>
        <Choice title="Solo el nombre" subtitle="Distingue a la persona, sin permisos." selected={!value.length} onPress={() => onChange([])} />
        {powerPresets.map((item) => {
          const allowed = item.permissions.every(can);
          return <Choice key={item.id} title={item.name} subtitle={allowed ? item.explanation : "Incluye permisos que tú no tienes."} disabled={!allowed} selected={preset === item.id} onPress={() => onChange([...item.permissions])} />;
        })}
      </View>
      {powerGroups.map((group) => (
        <View key={group.id} style={{ gap: 2 }}>
          <T variant="label" tone="muted">{group.name}</T>
          {group.powers.map((power) => (
            <Row
              key={power.id}
              title={power.name}
              subtitle={can(power.id) ? power.explanation : "No puedes dar un permiso que no tienes."}
              disabled={!can(power.id)}
              right={<Switch label={power.name} disabled={!can(power.id)} value={value.includes(power.id)} onChange={(on) => onChange(on ? [...value, power.id] : value.filter((id) => id !== power.id))} />}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
