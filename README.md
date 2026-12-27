# Nexo

Panel móvil para administrar servidores y servicios de tu red. Nexo reúne SSH, Pi-hole, WireGuard y Samba en una app para Android y guarda las credenciales en el almacenamiento seguro del dispositivo.

[![Android build](https://github.com/moder-io/nexo/actions/workflows/android-release.yml/badge.svg?branch=main)](https://github.com/moder-io/nexo/actions/workflows/android-release.yml)

[APK firmado](https://github.com/moder-io/nexo/releases/latest) · [Configurar servicios](docs/integraciones.md) · [Nexo PC para Fedora](https://github.com/moder-io/nexo-pc)

## Funciones

| Integración | Qué puedes hacer |
| --- | --- |
| [SSH](docs/integraciones.md#ssh-en-android) | Buscar servidores por nombre, usuario, host o puerto, ordenarlos y abrir una terminal. |
| [Pi-hole v6](docs/integraciones.md#pi-hole-v6) | Consultar actividad DNS, pausar el filtrado y filtrar reglas por dominio, lista y estado. |
| [WireGuard](docs/integraciones.md#wireguard-manual-en-raspberry-pi) | Ordenar clientes por tráfico o último contacto, localizar los que no registran contacto y pausar o reanudar el tráfico. |
| [Samba](docs/integraciones.md#samba-en-android) | Buscar y ordenar archivos por nombre o tamaño en ambos sentidos, crear carpetas, subir y descargar archivos. |

## Instalación

1. Descarga e instala el APK firmado desde la [última versión](https://github.com/moder-io/nexo/releases/latest). La publicación incluye `SHA256SUMS.txt` para comprobar la descarga.
2. Abre **Ajustes** en Nexo y añade una conexión siguiendo la [guía de integraciones](docs/integraciones.md).

Si ya tienes Nexo, abre el APK para instalar la actualización.

## Desarrollo local

Necesitas Node.js 22.18 o posterior dentro de la rama 22, npm y Python 3 para las pruebas. Para Android, instala JDK 17, Android SDK Platform 36 y Build Tools 36.0.0. Prepara un emulador o conecta un dispositivo con depuración USB.

```bash
git clone https://github.com/moder-io/nexo.git
cd nexo
npm ci
npm run android
```

Mantén habilitados los scripts de instalación de npm. El paso `postinstall` adapta Expo CLI, Metro, query-string, test-exclude y rimraf a las versiones corregidas de sus dependencias. Al actualizar Expo o React Native, revisa los ajustes de `scripts/compat-deps.cjs` y ejecuta `make check` y `npx expo export --platform web --platform android`.

| Plataforma | Alcance |
| --- | --- |
| Android | Plataforma de distribución con las cuatro integraciones. SSH y Samba requieren la compilación nativa de Nexo. |
| Web | Vista de desarrollo de la interfaz con `npm run web`. |
| iOS | Vista de desarrollo con `npm run ios`. Las integraciones HTTP quedan pendientes de validación. |

## Arquitectura

```mermaid
flowchart LR
    A["App · Expo y React Native"] --> B["Módulo Kotlin · Android"]
    B --> C["Servidores SSH y Samba"]
    A --> D["API de Pi-hole v6"]
    A --> E["Servicio WireGuard · Raspberry Pi"]
    A --> F["Almacenamiento seguro del dispositivo"]
```

- [`src/`](src/) contiene las pantallas de Expo Router, los perfiles y los clientes HTTP escritos en TypeScript.
- [`modules/nexo-network/`](modules/nexo-network/) implementa las conexiones SSH y Samba en Android.
- [`raspberry/`](raspberry/) contiene el servicio Python y la unidad systemd que usa la integración WireGuard. Nexo PC puede reutilizar la misma instancia.

## Pruebas

Tras instalar las dependencias, ejecuta `make check` con GNU Make para pasar en orden lint, el análisis de tipos y las pruebas de Node y Python.

```bash
npm run lint
npm run typecheck
npm test
npx expo export --platform web
```

El [flujo de Android](https://github.com/moder-io/nexo/actions/workflows/android-release.yml) también compila el APK y ejecuta las pruebas Kotlin. Para comprobar conexiones y transferencias en un dispositivo o emulador, sigue la [guía de verificación de Android](docs/verificacion-android.md).

## Contribuciones

Abre una [incidencia](https://github.com/moder-io/nexo/issues) para proponer mejoras o informar de errores. Incluye la versión, la plataforma y los pasos para reproducir el problema. Para enviar cambios, abre una pull request con una descripción y las comprobaciones realizadas.

Envía los problemas de seguridad por el [canal privado del proyecto](SECURITY.md). Elimina credenciales, claves y direcciones privadas de los registros y capturas que compartas.

## Publicación

Para preparar una versión, actualiza `version` en `app.json` y `package.json`, sincroniza el lockfile e incrementa `expo.android.versionCode`. Comprueba los valores con `node scripts/check-version.cjs <etiqueta-anterior>`. El flujo manual de GitHub requiere las credenciales de firma configuradas y el texto de `release_notes`. Las publicaciones incluyen el APK firmado, su checksum y las notas de la versión.

## Licencia

Distribuido bajo la [licencia MIT](LICENSE).
