# Nexo

Panel móvil configurable para supervisar servidores y controlar dispositivos domésticos. Cada persona añade sus propios equipos desde la app. Puedes usar Nexo en Android y iOS o abrir primero la demostración web.

## Empezar

Dentro de la carpeta del proyecto:

```bash
npm ci
npm start -- --lan
```

Escanea el código QR con Expo Go compatible con el SDK 54. El móvil y el ordenador deben estar en la misma red. También puedes abrir la demo con `npm run web`. La configuración real se hace en la app móvil.

## Añadir tus servidores

1. Abre **Servidores → Añadir servidor**.
2. Ponle un nombre e introduce una URL HTTPS de estado que el móvil pueda alcanzar. Por ejemplo, `https://servidor.example.com/healthz`.
3. Si la API requiere autenticación Bearer, introduce su token.
4. Guarda el servidor. Puedes añadir hasta 20 servidores directos, editarlos o quitarlos.

Para el estado, Nexo hace un `GET`. Un código HTTP 2xx cuenta como disponible. El contenido de la respuesta se ignora. La URL debe usar un certificado de confianza para el móvil.

Si tu servidor ofrece una acción en su API, por ejemplo reiniciar un servicio, asígnale un nombre e introduce la ruta, como `/api/reiniciar-servicio`. Nexo pide confirmación y envía un `POST` sin cuerpo a esa ruta en el mismo origen. Usa el mismo token si lo has configurado y espera un código 2xx. Si tu servidor solo ofrece SSH u otro protocolo, necesitarás una API HTTPS para usar estos controles.

## Conectar dispositivos domésticos

Puedes usar Home Assistant como integración opcional.

1. Genera un token de larga duración desde tu perfil de Home Assistant.
2. En **Ajustes**, introduce la dirección HTTPS de tu instancia y el token.
3. Si también quieres ver servidores a través de Home Assistant, añade los identificadores de sus entidades, separados por comas o saltos de línea. Por ejemplo, `binary_sensor.nas` para disponibilidad, `sensor.nas_cpu` para una métrica y `button.encender_nas` para una acción.
4. Pulsa **Probar y conectar**.

**Casa** muestra las luces, interruptores, ventiladores y sensores de Home Assistant. Las acciones de servidor se envían tras confirmarlas en pantalla. Para operaciones como Wake-on-LAN, configura primero la acción correspondiente en Home Assistant.

## Conexión y datos

Las configuraciones y los tokens se guardan en el almacenamiento seguro del móvil. Nexo actualiza estados al volver al primer plano y cada 30 segundos mientras está abierto. **Inicio** permite actualizarlos manualmente.

## Verificación local

```bash
npm run lint
npm run typecheck
npx expo export --platform all
```

[API de Home Assistant](https://developers.home-assistant.io/docs/api/rest/) · [Compatibilidad de Expo Go](https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/)
