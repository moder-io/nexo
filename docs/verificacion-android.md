# Verificación de integraciones en Android

Usa una compilación de Nexo en un dispositivo o emulador que pueda llegar a servidores de prueba. Registra el commit, el modelo o emulador, la versión de Android y el resultado por caso. Usa credenciales y archivos de prueba.

## SSH

1. Configura una cuenta de prueba en un servidor OpenSSH con clave de host ECDSA. Obtén su huella siguiendo la [guía de SSH](integraciones.md#ssh-en-android).
2. En **Servidores → Añadir servidor SSH**, guarda la conexión tras comprobar que Nexo muestra la misma huella.
3. Cierra y vuelve a abrir la app. En **Servidores**, toca el perfil para entrar en la terminal a pantalla completa y ejecuta `printf '%s\n' nexo-ssh-ok`.
4. Comprueba que el perfil sigue guardado y la terminal muestra `nexo-ssh-ok`. Usa Tab para completar un comando y la flecha ↑ para recuperar el anterior.
5. Ejecuta `sleep 60` y páralo con **^C**. Repite con **Ctrl** seguido de **c**. Verifica selección, copiar, pegar, teclado y que la terminal se redimensiona al abrir o cerrar el teclado.
6. Abre un programa interactivo disponible en el servidor, como `top`. Comprueba que la salida actualiza la pantalla y que Esc y las flechas se reciben. Vuelve a **Servidores** y abre de nuevo la conexión.
7. Con el teclado en pantalla, escribe una palabra sin espacios y comprueba que el cursor avanza con cada letra. Prueba tildes, ñ, Intro y Retroceso. Repite con las teclas **↵** y **⌫** de la barra y comprueba que cada pulsación se aplica una sola vez.
8. En un programa que capture texto sin ejecutarlo como comandos, pega más de 64 KiB con caracteres Unicode y comprueba su integridad. Sal de la sesión, pulsa **Reintentar** y verifica que se abre una terminal nueva.

## Samba

1. Configura un recurso SMB 2/3 de prueba con permiso de escritura y guarda la conexión en **Ajustes → Samba**.
2. En **Archivos**, crea una carpeta y sube un archivo pequeño con contenido conocido desde el selector de Android.
3. Vuelve a abrir la carpeta, descarga o comparte el archivo y comprueba que conserva el nombre y el contenido.
4. Repite la subida del mismo archivo y comprueba que el original se conserva.
5. En una carpeta anidada, usa la ruta superior para volver a un ancestro. Prueba la búsqueda y una carpeta con un listado largo.
6. Sube y descarga un archivo lo bastante grande como para que se vea el progreso. Si puedes interrumpir solo la lectura del directorio después de una escritura confirmada, comprueba el mensaje de éxito y vuelve a consultar con **Actualizar**.
7. Con dos archivos de tamaños distintos y una subcarpeta, alterna el orden y comprueba la suma. Filtra por **Archivos**, busca un nombre sin tildes y comprueba el total parcial. Pulsa **Limpiar filtros**, entra en la subcarpeta y comprueba que se mantiene el orden.

## Pi-hole v6

1. En **Red → Configurar Pi-hole**, guarda una instancia que sirva HTTP directamente. Prueba una dirección de panel como `http://pi.hole/admin/` con una contraseña válida.
2. Comprueba que **Red** consulta automáticamente las estadísticas y que el estado del filtro coincide con el de Pi-hole. Revisa la hora de consulta en **Inicio**.
3. Prueba a guardar con una contraseña incorrecta y comprueba que Nexo muestra el rechazo y conserva la conexión guardada.
4. Repite con una instancia que redirija de HTTP a HTTPS en el mismo nombre de servidor. Instala y valida su certificado según la [guía](integraciones.md#pi-hole-v6).
