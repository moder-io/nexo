# Política de seguridad

Envía los reportes mediante el [formulario privado de GitHub](https://github.com/moder-io/nexo/security/advisories/new). Incluye la versión de Nexo, la plataforma, la integración afectada, los pasos necesarios para reproducir el problema y el impacto observado. Usa cuentas de prueba y elimina contraseñas, tokens, claves privadas y datos de tu red antes de adjuntar capturas o registros.

## Alcance y límites de confianza

Nexo se conecta a los servidores configurados por el usuario. La revisión abarca la app, el módulo Android de SSH y Samba, el servicio de WireGuard para Raspberry Pi y la publicación del APK. Las respuestas de servidores, los nombres de archivos y los datos de peticiones al servicio de Raspberry cruzan límites de confianza.

## Controles que deben mantenerse

- Guarda las credenciales en el almacenamiento seguro del dispositivo y mantenlas fuera de los registros.
- Verifica la huella del servidor SSH en las conexiones posteriores a su confirmación. Requiere firma en las sesiones SMB.
- Protege las operaciones de WireGuard con el token del servicio y usa HTTPS entre el móvil y el proxy o servicio. La unidad incluida escucha en la interfaz local de la Raspberry por defecto.
- Comprueba el certificado del APK antes de publicarlo para preservar la cadena de actualización.

Los fallos que expongan credenciales, permitan actuar sin autorización, comprometan archivos o alteren la cadena de publicación son relevantes. Describe qué acceso necesita un tercero y qué datos u operaciones quedan afectados. Pi-hole admite HTTP por compatibilidad con instalaciones en redes locales de confianza. HTTPS protege las credenciales y la sesión en tránsito.
