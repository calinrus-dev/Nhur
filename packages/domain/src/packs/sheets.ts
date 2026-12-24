import type { MaskTemplate } from "../social/features";

function sheet(id: string, name: string, description: string, fields: string[], stats: string[], tags: string, texts: string[]): MaskTemplate {
  return {
    id,
    name,
    description,
    sections: [
      { id: "fields", kind: "fields", title: "Datos", fields: fields.map((label) => ({ label, value: "" })) },
      ...(stats.length ? [{ id: "stats", kind: "stats" as const, title: "Capacidades", stats: stats.map((label) => ({ label, value: 50, max: 100 })) }] : []),
      { id: "tags", kind: "tags", title: tags, tags: [] },
      ...texts.map((title, index) => ({ id: `text-${index}`, kind: "text" as const, title, text: "" })),
    ],
  };
}

/** Sheets to begin a Mask with, also the ones that the packs of the house bring. */
export const maskSheets: MaskTemplate[] = [
  sheet("fantasy", "Aventura fantástica", "Para espada, magia y caminos largos", ["Edad", "Origen", "Oficio", "Arma o reliquia"], ["Fuerza", "Destreza", "Ingenio", "Magia"], "Rasgos", ["Historia", "Qué busca"]),
  sheet("academy", "Academia", "Estudiantes, profesorado y secretos de pasillo", ["Curso", "Casa o club", "Asignatura favorita", "Compañía habitual"], ["Estudio", "Picardía", "Valor", "Popularidad"], "Fama", ["Cómo es", "Su secreto"]),
  sheet("scifi", "Ciencia ficción", "Naves, colonias y máquinas que dudan", ["Especie o modelo", "Nave o colonia", "Puesto", "Implantes"], ["Técnica", "Pilotaje", "Combate", "Empatía"], "Especialidades", ["Expediente", "Misión pendiente"]),
  sheet("slice", "Vida cotidiana", "Barrio, trabajo y gente que se cruza", ["Edad", "Trabajo", "Vive en", "Canción del momento"], [], "Manías", ["Un día cualquiera", "Lo que no cuenta"]),
  sheet("creature", "Criatura", "Bestias, familiares y compañeros", ["Especie", "Tamaño", "Hábitat", "Alimento favorito"], ["Instinto", "Velocidad", "Ternura", "Peligro"], "Costumbres", ["Cómo se comporta"]),
  sheet("faction", "Facción", "Gremios, casas y órdenes como personaje", ["Sede", "Lidera", "Miembros", "Emblema"], ["Poder", "Riqueza", "Influencia", "Lealtad"], "Valores", ["Historia", "Objetivos"]),
];
