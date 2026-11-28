# Nexo

Panel móvil para servidores, red y archivos. La app guarda las conexiones y credenciales en el almacenamiento seguro del dispositivo.

| Pantalla | Funciones |
| --- | --- |
| **Servidores** | Supervisión de servidores por HTTPS y, en Android, acceso SSH con comandos predefinidos. |
| **Red** | Estadísticas, filtrado y dominios de Pi-hole v6. Clientes y tráfico de una interfaz WireGuard manual. |
| **Archivos** | Explorar Samba, crear carpetas, subir archivos y descargar o compartirlos desde Android. |
| **Ajustes** | Probar, guardar, editar y quitar las conexiones. |

## Ejecutar

```bash
npm ci
npm run android
```

El comando requiere el SDK de Android y un emulador o un móvil con depuración USB. Samba y SSH usan un módulo nativo incluido en la compilación de Android. También se puede abrir una vista web sin conexiones en `npm run web`.

## Pi-hole v6

En **Ajustes → Pi-hole**, introduce el origen HTTPS de Pi-hole y la contraseña de aplicación o cuenta. Usa una contraseña de aplicación si activaste 2FA. La conexión necesita un certificado HTTPS de confianza para Android. En **Red**, puedes consultar el bloqueo y las estadísticas DNS, pausar el filtro durante cinco minutos, reactivarlo y gestionar reglas de dominios exactos. Si la contraseña de aplicación no tiene permisos para un cambio, revisa los permisos en tu instalación de Pi-hole.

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

En **Red**, puedes ver el último contacto y el tráfico acumulado de cada cliente. Al pausar un cliente, el servicio retira temporalmente sus `AllowedIPs` de la interfaz en ejecución. La acción **Reanudar** los restaura. Si vuelves a cargar la interfaz desde su configuración, se aplican las redes de esa configuración. Haz estas operaciones desde la LAN si quieres conservar acceso a la Raspberry al pausar el cliente del móvil. Si usas `SaveConfig=true` con `wg-quick`, reanuda los clientes antes de bajar la interfaz para conservar sus redes al guardar.

[Manual de WireGuard](https://github.com/WireGuard/wireguard-tools/blob/master/src/man/wg.8)

## Samba en Android

En **Ajustes → Samba**, añade el nombre o IP del servidor, el nombre del recurso compartido (por ejemplo, `documentos`), el usuario y su contraseña. El puerto predeterminado es 445. Nexo negocia SMB 2/3 con firma requerida. Usa la red local o tu túnel VPN. En **Archivos**, abre el recurso para navegar, crear carpetas, subir archivos sin sobrescribir otros y descargar o compartirlos.

## SSH en Android

En la Raspberry o el servidor, obtén la huella de la clave ECDSA desde una consola de confianza:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ecdsa_key.pub -E sha256
```

En **Ajustes → SSH**, pon el servidor, el usuario, esa huella y una contraseña o clave privada OpenSSH sin frase de paso. Para actualizar índices, el botón **Ejecutar apt-get update** envía `sudo -n /usr/bin/apt-get update` tras pedir confirmación. El usuario necesita permiso de sudo para ese comando en Debian, Ubuntu o Raspberry Pi OS. La app muestra la salida y el código de retorno. También puedes consultar el sistema, el tiempo activo, los discos y la memoria.

## Servidores HTTPS

En **Servidores → Añadir servidor**, guarda cualquier URL HTTPS de estado. Una respuesta 2xx indica disponibilidad. Puedes añadir un token Bearer y una ruta POST del mismo origen para una acción que ya exista en tu API.

## Verificación

```bash
npm run lint
npm run typecheck
npx expo export --platform web
```
