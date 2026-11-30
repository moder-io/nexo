# Nexo

Nexo es un panel móvil para gestionar servidores SSH, consultar Pi-hole y WireGuard y acceder a recursos Samba. Las conexiones y credenciales se guardan en el almacenamiento seguro del dispositivo.

| Pantalla | Funciones |
| --- | --- |
| **Servidores** | Varios servidores SSH en Android con una terminal por conexión seleccionada. |
| **Red** | Actividad DNS y filtrado de Pi-hole v6. Clientes, búsqueda y tráfico de una interfaz WireGuard manual. |
| **Archivos** | Explorar Samba, crear carpetas, subir archivos y descargar o compartirlos desde Android. |
| **Ajustes** | Probar, guardar, editar y quitar las conexiones. |

## Instalar en Android

Descarga el APK de la [última versión](https://github.com/moder-io/nexo/releases/latest). Cada publicación incluye un archivo `SHA256SUMS.txt` para verificar la descarga. Si ya tienes Nexo instalado, puedes abrir el APK para actualizarlo.

## Desarrollo local

Usa Node.js 22.18 o posterior dentro de la rama 22 y npm. Para ejecutar las pruebas del servicio de Raspberry necesitas Python 3. Para compilar Android, usa JDK 17, Android SDK Platform 36 y Build Tools 36.0.0. Configura el SDK y prepara un emulador o un dispositivo con depuración USB.

```bash
npm ci
npm run android
```

| Plataforma | Alcance |
| --- | --- |
| Android | Plataforma de distribución. SSH y Samba requieren la compilación nativa de Nexo. Pi-hole y WireGuard se configuran en la app. |
| Web | Vista de la interfaz con `npm run web`. La exportación se verifica en CI. |
| iOS | Vista de desarrollo con `npm run ios`. Las integraciones HTTP se pueden configurar en la app móvil y quedan pendientes de validación en iOS. SSH y Samba requieren Android. |

## Configurar las integraciones

### Pi-hole v6

En **Ajustes → Pi-hole**, introduce el origen HTTP o HTTPS de Pi-hole y la contraseña de aplicación o cuenta. Por ejemplo, `http://192.168.1.10` o `https://pihole.example.com`. Usa una contraseña de aplicación si activaste 2FA. En Android, usa HTTP en una red local de confianza, ya que las credenciales viajan sin cifrar. Para HTTPS, el certificado debe ser de confianza para el dispositivo. En **Red**, puedes consultar el bloqueo y las estadísticas DNS, pausar el filtro durante 5, 15, 30 o 60 minutos, reactivarlo y gestionar reglas de dominios exactos. En **Actividad DNS** puedes consultar los diez primeros dominios permitidos, dominios bloqueados y clientes. Si la contraseña de aplicación no tiene permisos para un cambio, revisa los permisos en tu instalación de Pi-hole.

[Documentación de la API de Pi-hole](https://docs.pi-hole.net/api/)

### WireGuard manual en Raspberry Pi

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

### Samba en Android

En **Ajustes → Samba**, añade el nombre o IP del servidor, el nombre del recurso compartido (por ejemplo, `documentos`), el usuario y su contraseña. El puerto predeterminado es 445. Nexo negocia SMB 2/3 con firma requerida. Usa la red local o tu túnel VPN. En **Archivos**, abre el recurso para navegar, crear carpetas, subir archivos sin sobrescribir otros y descargar o compartirlos. Las subidas leen el documento directamente desde el selector de Android. Las copias para compartir caducan tras 24 horas y Nexo las limpia al inicializar el módulo o al descargar otro archivo.

### SSH en Android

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

## Contribuir

Abre una [incidencia](https://github.com/moder-io/nexo/issues) para informar de un error o proponer una mejora. Para errores, indica la versión de Nexo, la plataforma y los pasos para reproducirlos. Anonimiza las direcciones privadas y elimina credenciales, tokens y claves de los registros o capturas.

Para enviar cambios, abre una pull request con una descripción y los resultados de las comprobaciones anteriores. El flujo [Android build](https://github.com/moder-io/nexo/actions/workflows/android-release.yml) ejecuta lint, TypeScript y las pruebas de Node, Python y Kotlin, exporta la vista web y compila el APK. Si tu cambio afecta a las conexiones o a la transferencia de archivos, sigue la [verificación de integraciones en Android](docs/verificacion-android.md).

Los problemas de seguridad se reportan por el [canal privado descrito en la política de seguridad](SECURITY.md).

## Publicar una versión de Android

1. Actualiza `version` en `app.json` y `package.json`, sincroniza el lockfile con `npm install --package-lock-only` e incrementa `expo.android.versionCode`.
2. Una vez fusionados los cambios en `main`, ejecuta **Android build → Run workflow** sobre `main` e indica los cambios de la versión en `release_notes`.
3. El flujo compara la versión con la última publicación, compila, firma y verifica el APK. GitHub Releases recibe el APK, su checksum y las notas introducidas.
