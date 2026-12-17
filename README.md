# Quewar Outdoors

Aplicación estática para publicar en GitHub Pages. El panel conserva los módulos de pedidos, calendario, productos, stock, insumos, producción y finanzas. La persistencia y el inicio de sesión se realizan mediante Google Apps Script y una planilla de Google Sheets dentro de la carpeta de Drive configurada.

## Backend de Google Apps Script

El proyecto fuente está en `apps-script/Code.gs`. Crea automáticamente una planilla en la carpeta `1FnKMEhtbeSlb6gUlEetSLKyQA-ML51me` y las pestañas:

- `Pedidos` y `DetallePedidos`: registros administrables de pedidos y sus productos.
- `DatosApp`: estado de productos, stock, insumos, gastos y configuración; se guarda como JSON en bloques para no superar el límite de una celda.
- `Administrador`: cuentas de acceso con perfiles de administración o gestión de pedidos. Las claves se almacenan como hash con salt.

El backend comienza vacío y no importa datos de archivos u hojas anteriores. Se configura una nueva cuenta administradora durante el primer inicio.

### Instalación

1. Crea un proyecto en [Google Apps Script](https://script.google.com/) y copia el contenido de `apps-script/Code.gs` en `Code.gs`.
2. En **Configuración del proyecto → Propiedades del script**, agrega `ADMIN_SETUP_KEY` con un valor aleatorio de al menos 32 caracteres. No lo guardes en este repositorio ni lo compartas por chat.
3. En el editor, ejecuta `getAuthStatus` una vez y autoriza los permisos solicitados. Esto crea la planilla nueva y sus pestañas vacías.
4. Implementa como **Aplicación web**, ejecutada como tu cuenta y accesible para cualquiera. La interfaz autentica al administrador; las operaciones de datos requieren una sesión válida.
5. Actualiza `gasWebAppUrl` en `js/config.js` con la URL `/exec` de la implementación y publica el sitio en GitHub Pages.
6. Abre el sitio de Pages. En el primer inicio, completa la configuración del administrador con la clave `ADMIN_SETUP_KEY` y una contraseña de al menos 12 caracteres. La clave de instalación se elimina del proyecto al completar esta configuración.

### Actualizar el backend

Cuando cambie `apps-script/Code.gs`, copia su contenido actualizado al proyecto de Apps Script y crea una nueva versión en **Implementar → Administrar implementaciones → Editar → Nueva versión → Implementar**. La URL `/exec` normalmente se mantiene igual.

El administrador puede crear usuarios y activar o desactivar sus cuentas desde **Usuarios y permisos**. El perfil **Gestión de pedidos** solo accede a pedidos, calendario y mis pedidos; los datos de costos, stock y finanzas quedan reservados al administrador. La cuenta que implementa el script necesita permiso de edición en la carpeta de Drive. En el primer acceso, el script crea allí la planilla y solicita autorización para Drive y Sheets. No edites los encabezados de las pestañas: el servidor los valida.

La aplicación transmite el token de sesión en cada operación autenticada. El enlace `?demo=1` continúa disponible para probar el frontend localmente; esa demo guarda sus cambios solo en el navegador.
