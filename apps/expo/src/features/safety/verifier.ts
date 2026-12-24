import type { AgeVerifier } from "@nhur/domain";
import { confirm } from "@/ui";

/** Only checks that the screens react to a proof. It proves nothing about anybody. */
const simulated: AgeVerifier = {
  method: "demo",
  title: "Comprobación simulada",
  detail: "Solo en la demostración: no comprueba nada de verdad.",
  verify: async (threshold) =>
    (await confirm({
      title: "Comprobación simulada",
      body: `Aquí se abriría tu cartera digital o el servicio que elijas, y a Nhur solo le llegaría un sí o un no a «mayor de ${threshold}». En la demostración, basta con que digas que sí.`,
      action: "Simular que sí",
    }))
      ? { threshold, method: "demo", at: new Date().toISOString() }
      : null,
};
/** The first real one goes here. With an account there is none yet, so what is +18 stays closed. */
export const ageVerifiers = (demo: boolean): AgeVerifier[] => (demo ? [simulated] : []);
