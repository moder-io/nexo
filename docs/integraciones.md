# Configurar las integraciones

## Pi-hole v6

En **Ajustes → Pi-hole**, introduce el origen HTTP o HTTPS de Pi-hole y la contraseña de aplicación o cuenta. Por ejemplo, `http://192.168.1.10` o `https://pihole.example.com`. Usa una contraseña de aplicación si activaste 2FA. En Android, usa HTTP en una red local de confianza, ya que las credenciales viajan sin cifrar. Para HTTPS, el certificado debe ser de confianza para el dispositivo. En **Red**, puedes consultar el bloqueo y las estadísticas DNS, pausar el filtro durante 5, 15, 30 o 60 minutos, reactivarlo y gestionar reglas de dominios exactos. En **Actividad DNS** puedes consultar los diez primeros dominios permitidos, dominios bloqueados y clientes. Si la contraseña de aplicación no tiene permisos para un cambio, revisa los permisos en tu instalación de Pi-hole.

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

En **Archivos**, combina la búsqueda por nombre con **Carpetas** o **Archivos**. Pulsa **Orden** para alternar entre nombre y tamaño descendente. El total suma solo los archivos visibles de la carpeta actual. Al entrar en otra carpeta se limpian los filtros y se conserva el orden.

## SSH en Android

En **Ajustes → Añadir servidor SSH**, indica el servidor, el usuario y una contraseña o clave privada OpenSSH sin frase de paso. Puedes guardar varias conexiones y ponerles nombres para identificarlas. En la primera conexión, compara la huella ECDSA que muestra Nexo con la que obtengas desde una consola de confianza del servidor:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ecdsa_key.pub -E sha256
```

Confirma si coinciden. Nexo guarda la huella y bloquea las conexiones si cambia. Si el cambio de clave era esperado, quita la conexión guardada, configúrala de nuevo y comprueba la nueva huella.

En **Servidores**, toca el perfil para abrir la terminal interactiva a pantalla completa. Escribe comandos y consulta su salida en la misma sesión. **Ctrl+C** interrumpe el comando en curso. Usa Tab para completar comandos y ↑ para recuperar el anterior en shells compatibles.
