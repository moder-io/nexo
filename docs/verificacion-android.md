# Verificación de integraciones en Android

Usa una compilación de Nexo en un dispositivo o emulador que pueda llegar a servidores de prueba. Registra el commit, el modelo o emulador, la versión de Android y el resultado por caso. Usa credenciales y archivos de prueba.

## SSH

1. Configura una cuenta de prueba en un servidor OpenSSH con clave de host ECDSA. Obtén su huella siguiendo el [guía de SSH](integraciones.md#ssh-en-android).
2. En **Ajustes → Añadir servidor SSH**, guarda la conexión tras comprobar que Nexo muestra la misma huella.
3. Cierra y vuelve a abrir la app. En **Servidores**, selecciona el perfil, abre la terminal y ejecuta `printf '%s\n' nexo-ssh-ok`.
4. Comprueba que el perfil sigue guardado y la terminal muestra `nexo-ssh-ok`.

## Samba

1. Configura un recurso SMB 2/3 de prueba con permiso de escritura y guarda la conexión en **Ajustes → Samba**.
2. En **Archivos**, crea una carpeta y sube un archivo pequeño con contenido conocido desde el selector de Android.
3. Vuelve a abrir la carpeta, descarga o comparte el archivo y comprueba que conserva el nombre y el contenido.
4. Repite la subida del mismo archivo y comprueba que el original se conserva.

## Pi-hole v6

1. En **Ajustes → Pi-hole**, guarda el origen de una instancia de prueba con una contraseña válida.
2. Abre **Red**. Comprueba que aparecen las estadísticas y que el estado del filtro coincide con el de la interfaz de Pi-hole.
3. Prueba a guardar con una contraseña incorrecta y comprueba que Nexo muestra el rechazo y conserva la conexión guardada.
