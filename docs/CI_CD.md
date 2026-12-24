# CI and native builds

## What runs without secrets

[Nhur CI](../.github/workflows/main_pipeline.yaml) runs on pull requests, pushes to main/develop and manual dispatch.

- **Quality:** reproducible install, strict types, lint with zero warnings, Jest coverage, PostgreSQL authorization/idempotency tests, local documentation links, SDK compatibility and an audit gate for high/critical dependency findings. The audit retries transient registry failures up to two times; vulnerability failures and unresolved registry errors still fail the job.
- **Bundle (web):** Expo static export.
- **Bundle (native):** Android and iOS JavaScript/asset exports.
- **CI ready:** stable aggregate check that fails if any required job fails or is skipped.

Jobs use Node from .nvmrc, read-only repository permissions, bounded timeouts and cancellation of outdated runs. Coverage and bundles are retained for seven days. Bundles are artifacts, not deployed websites or signed apps. Tests do not require production credentials.

[Dependabot](../.github/dependabot.yml) checks npm and Actions weekly. Expo-family updates are grouped; SDK alignment still requires review.

## Connecting GitHub

The repository is [calinrus-dev/Nhur](https://github.com/calinrus-dev/Nhur). A rule on `main` asks for a pull request and for **CI ready**. Settings of the account are not changed by committing YAML.

The workflows are committed and active. Inspect [Actions](https://github.com/calinrus-dev/Nhur/actions) for the result of each revision.

## APK de prueba sin EAS

[Nhur Android preview](../.github/workflows/android-preview.yml) compila en GitHub un APK ARM64 instalable y lo deja como artefacto durante 14 días. Se lanza con la etiqueta `apk` en una pull request o a mano desde Actions. Usa la firma de desarrollo de la plantilla, así que se instala encima de una compilación local anterior con `adb install -r`. Sin variables de Supabase en el repositorio abre la demostración.

## EAS setup

[eas.json](../apps/expo/eas.json) defines preview (internal distribution, Android APK) and production (store build with remote version increments). Builds use the corresponding EAS environment and pinned Node version. Neither profile uploads to stores.

Before using [Nhur EAS Build](../.github/workflows/eas-build.yml):

1. Install/select a reviewed exact EAS CLI version. Run EAS login, init and build:configure from `apps/expo` interactively for the actual Nhur account.
2. Commit the real `expo.owner` and `expo.extra.eas.projectId` to `apps/expo/app.json`. Android/iOS already use `com.calinrus.nhur`; verify this chosen identifier before the first store registration. See [native identity](APP_IDENTITY.md).
3. Configure signing credentials and complete a successful interactive build for each target platform. Register iOS devices for internal distribution where required.
4. Configure public app variables in EAS preview/production environments. Private service credentials belong to backend services. Notices on phones need their own keys and `GOOGLE_SERVICES_JSON`: [PUSH.md](PUSH.md#encenderlo).
5. Add the GitHub repository secret `EXPO_TOKEN` with appropriate Expo access. Set the repository variable `EAS_CLI_VERSION` to the exact validated CLI version.
6. Builds are restricted to main and manual dispatch. If the account later supports protected GitHub environments, add preview/production environments and the job's environment field to require release reviewers. These are optional; EAS preview/production environments are configured independently.
7. Dispatch **Nhur EAS Build** from main, choosing platform and profile. It re-runs verification, checks setup, waits for EAS, and reports the build result.

The [preflight script](../scripts/check-eas.mjs) fails with a useful list when setup is missing; it does not print credentials. Branches other than main are skipped. EAS signing/project authorization are ultimately validated by EAS.

`app.json` names the Expo project of Nhur; a fork replaces `owner` and `projectId` with its own. No signing identity or paid build is assumed. A custom development client and OTA updates are not configured. Add expo-dev-client or expo-updates with their own runtime/versioning checks when needed.

## Local Android preview

For a connected Android device, use the installed Android SDK and a compatible JDK. From `apps/expo`, run `npx expo prebuild --platform android --no-install`; the generated native directories stay ignored by Git. `npm run android` now builds and launches the native development app.

For a standalone preview, from `apps/expo/android` run `gradlew.bat :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --console=plain --max-workers=4` on Windows with `JAVA_HOME`, `ANDROID_HOME` and `NODE_ENV=production` set for that command. This architecture targets the connected ARM64 phone; build the appropriate architectures for other devices. The output is `app/build/outputs/apk/release/app-release.apk` and includes the JavaScript and assets, so Metro is not needed at runtime.

On a host with limited RAM, cap Gradle, Metro and Ninja separately: Gradle's `--max-workers` alone does not bound JavaScript or C++ workers. From `apps/expo/android`, the following Linux command uses one worker per compiler and limits Java/Node heaps. It reuses existing build outputs; no clean or cache deletion is required:

```sh
JAVA_HOME=/usr/lib/jvm/java-17-openjdk NODE_ENV=production \
NODE_OPTIONS=--max-old-space-size=1536 CMAKE_BUILD_PARALLEL_LEVEL=1 \
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a \
  --console=plain --max-workers=1 --no-parallel --no-daemon \
  '-Dorg.gradle.jvmargs=-Xmx1536m -XX:MaxMetaspaceSize=512m' \
  -Pkotlin.compiler.execution.strategy=in-process \
  -I ../../../scripts/android-low-memory.gradle
```

Use the installed JDK/SDK paths for the current host. The init script is checked in at [android-low-memory.gradle](../scripts/android-low-memory.gradle). Heap limits do not cap the entire host's RAM; inspect available memory before starting other heavy tasks.

The generated template uses its development signing key for this local preview. It is not a store-signed release. Install with `adb -s <connected-device> install -r <apk-path>` and verify `com.calinrus.nhur` starts without a runtime crash. Never uninstall an existing app to bypass a signing conflict: preserve its data and resolve the signing identity instead.

See [Expo local compilation](https://docs.expo.dev/guides/local-app-development/) for the supported native workflow. EAS credentials and production signing remain separate from this local installation.

This local build has been installed over an earlier one, without uninstalling or clearing data, and starts cleanly on a connected ARM64 Android phone. An unrestricted native build can exhaust the memory of a 16 GB host; the command above completes there and its incremental rebuilds reuse most tasks. If `adb install` returns an empty failure, `adb install --no-streaming -r <apk-path>` works. The [QA record](UI_QA.md) has the interaction tests and measurements.

## Configuración de una compilación de producción

En web, `npm run export:web:production` ejecuta la auditoría de dependencias y comprueba el destino antes de generar el paquete. El perfil EAS de producción activa la misma comprobación. Una compilación de producción necesita un endpoint HTTPS y una clave publicable de Supabase o un JWT público heredado con rol `anon`. El workflow de producción ejecuta también `npm run audit:ci`.

El entorno de producción declara `NHUR_PRODUCTION_SUPABASE_ORIGIN` con el origen exacto revisado y `NHUR_PRODUCTION_SUPABASE_PLAN` con `free` o `pro-with-spend-cap`. Son valores del proceso de compilación. Revisar el plan y el Spend Cap en la organización Supabase antes de declararlos. El build verifica la declaración y bloquea Realtime, analítica y envío de fallos hasta que tengan presupuesto. Los proyectos Free pueden sufrir restricciones al agotar la cuota. Pro con Spend Cap cubre determinados excesos, mientras compute, dominios, réplicas, ramas y otros complementos se presupuestan por separado. [Control de costes](https://supabase.com/docs/guides/platform/cost-control) · [Medición de Nhur](BACKEND.md#peticiones-cuotas-y-latencia).

Expo Router 57 usa la interfaz CommonJS de `query-string` 7. El pequeño adaptador de [decodificación](../packages/query-decoder/index.cjs) conecta esa interfaz con la versión 0.5.1 corregida de `decode-uri-component`. La prueba de rutas comprueba la lectura de texto acentuado y espacios tras una instalación limpia.

## Release checklist

Use a green CI revision. Update app/package version and CHANGELOG; validate on devices, privacy and moderation flows; build the production profile; inspect the result. Store submission, OTA delivery and public web deployment require a separate explicit release step.

## References

- [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/)
- [EAS configuration](https://docs.expo.dev/eas/json/)
- [Builds from CI](https://docs.expo.dev/build/building-on-ci/)
- [Checkout](https://github.com/actions/checkout), [Node setup](https://github.com/actions/setup-node), [artifacts](https://github.com/actions/upload-artifact)
