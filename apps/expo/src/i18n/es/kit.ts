export const time = {
  now: "Ahora",
  minutes: (count: number) => `Hace ${count} min`,
  hours: (count: number) => `Hace ${count} h`,
  days: (count: number) => `Hace ${count} d`,
};
export const kit = {
  back: "Volver",
  close: "Cerrar",
  cancel: "Cancelar",
  remove: "Quitar",
  search: "Buscar",
  clearSearch: "Borrar búsqueda",
  panel: "Panel",
  online: "En línea",
  away: "Ausente",
  level: (level: number, name?: string) => `Nv ${level}${name ? ` · ${name}` : ""}`,
  color: {
    hue: "Tono",
    code: (color: string) => `${color} en hexadecimal`,
    use: (hex: string) => `Usar ${hex}`,
    shade: (color: string) => `${color}: saturación y luz`,
    shadeValue: (saturation: number, light: number) => `Saturación ${saturation} %, luz ${light} %`,
    vivid: "Más saturación",
    pale: "Menos saturación",
  },
};
