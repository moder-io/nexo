# Nexo

Panel móvil para servidores, red y archivos. La app guarda las conexiones y credenciales en el almacenamiento seguro del dispositivo.

| Pantalla | Funciones |
| --- | --- |
| **Servidores** | Varios servidores SSH en Android con una terminal por conexión seleccionada. |
| **Red** | Actividad DNS y filtrado de Pi-hole v6. Clientes, búsqueda y tráfico de una interfaz WireGuard manual. |
| **Archivos** | Explorar Samba, crear carpetas, subir archivos y descargar o compartirlos desde Android. |
| **Ajustes** | Probar, guardar, editar y quitar las conexiones. |

## Ejecutar

```bash
npm ci
npm run android
```

El comando requiere el SDK de Android y un emulador o un móvil con depuración USB. Samba y SSH usan un módulo nativo incluido en la compilación de Android. También se puede abrir una vista web sin conexiones en `npm run web`.

## Pi-hole v6

En **Ajustes → Pi-hole**, introduce el origen HTTPS de Pi-hole y la contraseña de aplicación o cuenta. Usa una contraseña de aplicación si activaste 2FA. La conexión necesita un certificado HTTPS de confianza para Android. En **Red**, puedes consultar el bloqueo y las estadísticas DNS, pausar el filtro durante 5, 15, 30 o 60 minutos, reactivarlo y gestionar reglas de dominios exactos. En **Actividad DNS** puedes consultar los diez primeros dominios permitidos, dominios bloqueados y clientes. Si la contraseña de aplicación no tiene permisos para un cambio, revisa los permisos en tu instalación de Pi-hole.

[Documentación de la API de Pi-hole](https://docs.pi-hole.net/api/)

## WireGuard manual en Raspberry Pi

Nexo consulta un servicio pequeño que se ejecuta junto a WireGuard. Configura la interfaz y el token en la Raspberry y, en **Ajustes → WireGuard**, guarda la dirección HTTPS y ese token.

1. Instala Python 3 y WireGuard en la Raspberry. Desde el clon de este repositorio, instala el script y crea la cuenta del servicio.

   ```bash
   sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin nexo-wireguard
   sudo install -D -m 0755 raspberry/nexo-wireguard.py /usr/local/lib/nexo/nexo-wireguard.py
   sudo install -d -m 0750 -o root -g nexo-wireguard /etc/nexo-wireguard
   sudo sh -c 'umask 077; test -s /etc/nexo-wireguard/token || openssl rand -hex 32 > /etc/nexo-wireguard/token'
   sudo chown root:nexo-wireguard /etc/nexo-wireguard/token
   sudo chmod 0640 /etc/nexo-wireguard/token
   sudo install -m 0644 raspberry/nexo-wireguard.service /etc/systemd/system/nexo-wireguard.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now nexo-wireguard.service
   ```

   La unidad usa `wg0` por defecto. Si tu interfaz tiene otro nombre, ajusta `--interface` en la unidad antes de iniciarla.

2. Conecta un proxy HTTPS de confianza a `127.0.0.1:4877` en la Raspberry. Por ejemplo, para Caddy con un dominio y certificado configurados:

   ```caddyfile
   wireguard.example.com {
       reverse_proxy 127.0.0.1:4877
   }
   ```

   También puedes ejecutar el script con `--cert` y `--key` si quieres que escuche con TLS directamente. El móvil debe alcanzar ese origen por tu red o VPN.

3. Lee el token con `sudo cat /etc/nexo-wireguard/token` en tu Raspberry y guárdalo en Nexo.

En **Red**, puedes ver los totales de tráfico, buscar clientes y filtrar los pausados o los que tuvieron contacto en los últimos tres minutos al consultar. La versión actual del servicio muestra además el endpoint y el intervalo keepalive de cada cliente. Si ya lo tienes instalado, repite el comando de instalación del script y reinicia con `sudo systemctl restart nexo-wireguard.service` para ver esos detalles. Al pausar un cliente, el servicio retira temporalmente sus `AllowedIPs` de la interfaz en ejecución. La acción **Reanudar** los restaura. Si vuelves a cargar la interfaz desde su configuración, se aplican las redes de esa configuración. Haz estas operaciones desde la LAN si quieres conservar acceso a la Raspberry al pausar el cliente del móvil. Si usas `SaveConfig=true` con `wg-quick`, reanuda los clientes antes de bajar la interfaz para conservar sus redes al guardar.

[Manual de WireGuard](https://github.com/WireGuard/wireguard-tools/blob/master/src/man/wg.8)

## Samba en Android

En **Ajustes → Samba**, añade el nombre o IP del servidor, el nombre del recurso compartido (por ejemplo, `documentos`), el usuario y su contraseña. El puerto predeterminado es 445. Nexo negocia SMB 2/3 con firma requerida. Usa la red local o tu túnel VPN. En **Archivos**, abre el recurso para navegar, crear carpetas, subir archivos sin sobrescribir otros y descargar o compartirlos. Las subidas leen el documento directamente desde el selector de Android. Las copias para compartir caducan tras 24 horas y Nexo las limpia al inicializar el módulo o al descargar otro archivo.

## SSH en Android

En **Ajustes → Añadir servidor SSH**, indica el servidor, el usuario y una contraseña o clave privada OpenSSH sin frase de paso. Puedes guardar varias conexiones y ponerles nombres para identificarlas. En la primera conexión, compara la huella ECDSA que muestra Nexo con la que obtengas desde una consola de confianza del servidor:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ecdsa_key.pub -E sha256
```

Confirma si coinciden. Nexo guarda la huella y bloquea las conexiones si cambia. Si el cambio de clave era esperado, quita la conexión guardada, configúrala de nuevo y comprueba la nueva huella.

En **Servidores**, selecciona una conexión y pulsa **Abrir terminal**. Escribe comandos y consulta su salida en la misma sesión. **Ctrl+C** interrumpe el comando en curso. La terminal está orientada a comandos por línea.

## Verificación

```bash
npm run lint
npm run typecheck
npm test # Node.js 22 y Python 3
npx expo export --platform web
```

## Publicar una versión de Android

1. Actualiza las versiones de `app.json`, `package.json` y `package-lock.json`. Incrementa también `expo.android.versionCode` para que Android pueda instalar la actualización. Sube el commit a `main` y comprueba que pasa el flujo [Android build](https://github.com/moder-io/nexo/actions/workflows/android-release.yml).
2. Con los secretos de repositorio `ANDROID_SIGNING_KEY_BASE64` (el PKCS#12 original en Base64) y `ANDROID_SIGNING_PASSWORD` configurados, ejecuta **Run workflow** sobre `main`. El flujo firma el APK con el alias `nexo` y publica `v<versión>` con el APK y su suma SHA-256.
3. Si la firma se hace localmente, descarga el artefacto `nexo-android-signing-input` de la ejecución correcta de `main`. Puedes reutilizar ese APK sin recompilar.

### Recuperar la firma en el equipo de publicación

La copia cifrada de la clave original se guarda en `~/.local/state/nexo/android-signing/`. El paquete `v1.0.0-recovery.cms` contiene el PKCS#12 y su contraseña. Para abrirlo hacen falta también `recovery-cert.pem` y `recovery-key.pem` del mismo directorio. Mantén la clave de recuperación fuera de Git, con acceso restringido y una copia segura separada del paquete cifrado.

Desde el directorio que contiene el APK extraído del artefacto, ejecuta este bloque en Bash. Ajusta `version` si estás publicando otra versión. Requiere OpenSSL y Android SDK Build Tools 36.0.0.

```bash
(
  set -euo pipefail
  umask 077
  version=1.2.1
  recovery_dir="$HOME/.local/state/nexo/android-signing"
  toolchain="${ANDROID_HOME:?Configura ANDROID_HOME}/build-tools/36.0.0"
  sign_dir="$(mktemp -d)"
  trap 'unlink "$sign_dir/nexo.p12" 2>/dev/null || true; unlink "$sign_dir/password" 2>/dev/null || true; rmdir "$sign_dir"' EXIT

  openssl cms -decrypt -binary -inform DER \
    -in "$recovery_dir/v1.0.0-recovery.cms" \
    -recip "$recovery_dir/recovery-cert.pem" \
    -inkey "$recovery_dir/recovery-key.pem" |
    tar -xzf - -C "$sign_dir" nexo.p12 password

  apk="Nexo-v$version-Android.apk"
  "$toolchain/apksigner" sign --ks "$sign_dir/nexo.p12" --ks-type PKCS12 \
    --ks-key-alias nexo --ks-pass "file:$sign_dir/password" --out "$apk" app-release.apk
  fingerprint="$("$toolchain/apksigner" verify --print-certs "$apk" |
    sed -n 's/^Signer #1 certificate SHA-256 digest: //p')"
  test "$fingerprint" = 'f2533ae24a293a1d476a0bf688d49590c4f65ff9704e3385e7b4c7ef93ece811'
  "$toolchain/aapt" dump badging "$apk" | sed -n '1p'
  sha256sum "$apk" > SHA256SUMS.txt
)
```

Comprueba que el paquete es `io.moder.nexo` y que la versión y el código coinciden con `app.json` del commit compilado. Publica el APK firmado y `SHA256SUMS.txt` en GitHub Releases con la etiqueta `v<versión>` apuntando al SHA de esa compilación. Si solo tienes acceso mediante el conector de GitHub, el [flujo de publicación local de la 1.1.1](https://github.com/moder-io/nexo/blob/92a2574e83659441e4c8363f9d1f3a30aa876769/.github/workflows/android-publish.yml) muestra cómo reconstruir y verificar el APK en Actions a partir del artefacto y de un archivo de diferencias. Ese archivo contiene bytes del APK firmado, sin incluir material de firma.
