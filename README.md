# Jon Contabilidad

Aplicación de partida doble para registrar movimientos, consultar saldos y preparar informes en web, Android e iOS.

[Probar con datos de ejemplo](https://jon-contabilidad.jon-contabilidad.workers.dev) · [Beta para Android e iPhone](https://github.com/Jonathan-stack-eng/jon-contabilidad/releases/tag/ios-prueba-49657019712)

Una venta a crédito aumenta los ingresos antes de que entre dinero en caja. Diseñé el diario y los informes para poder seguir esa diferencia desde el registro de la venta hasta el último cobro.

![Panel del negocio ficticio Taller Horizonte con saldos, ingresos, gastos y cuentas pendientes](docs/vista.png)

**Prueba el flujo.** Elige **Probar sin conexión**, registra una venta a crédito de 100 USD y un cobro de 40 USD para el mismo cliente. El saldo por cobrar aumenta en 60 USD y el cobro no vuelve a contabilizarse como ingreso.

## Decisiones de implementación

- El [libro diario](src/book.js) registra importes enteros en centavos. Una clave por operación evita duplicados al reintentar y las correcciones crean asientos inversos.
- Los [informes](src/reports.js) calculan el resultado del período y los saldos al cierre. Las [pruebas del libro](test/ledger.test.js) cubren las reglas contables.
- React y Capacitor comparten interfaz. La API local usa Node.js y SQLite. En [Cloudflare Workers](cloud/worker.js), D1 guarda una versión del libro para detectar escrituras simultáneas.

## Probar desde el celular

Abre la web en Safari o Chrome. La [beta móvil](https://github.com/Jonathan-stack-eng/jon-contabilidad/releases/tag/ios-prueba-49657019712) incluye el APK y el IPA sin firmar.

1. Pulsa **Probar sin conexión** para explorar un negocio ficticio. Los cambios del ejemplo se pierden al salir o recargar.
2. Para sincronizar, pulsa **Registrarme** y usa el código de invitación entregado por separado. Elige una contraseña única de al menos 12 caracteres. Nunca envíes el código ni la contraseña al repositorio.
3. Desde el otro dispositivo inicia sesión con el mismo correo y contraseña. Pulsa **Sincronizar** después de guardar en el primer dispositivo.
4. El libro remoto empieza vacío. La base SQLite del equipo, las sesiones y las cuentas locales permanecen separadas de la nube.

La compilación de prueba usa el mismo código React con Capacitor 7.4.3 y Android SDK 35 en GitHub Actions. El proyecto nativo principal mantiene Capacitor 9. La APK tiene firma de depuración temporal. Una compilación posterior puede requerir desinstalar la anterior si cambia la firma. No se distribuye por Play Store. Para iPhone se ofrece acceso web y un flujo de compilación de IPA para firma personal.

## iPhone desde Windows

**Acceso directo**. Abre la web en Safari, pulsa Compartir, Añadir a pantalla de inicio y activa Abrir como app web. No necesitas renovar una firma para esta opción.

**Versión nativa**. La tarea [iPhone en GitHub Actions](https://github.com/Jonathan-stack-eng/jon-contabilidad/actions/workflows/iphone.yml) usa macOS, Xcode y el proyecto Capacitor para iOS 16 o superior. El resultado se empaqueta sin firma y no se instala tocando el archivo. Se necesita una firma válida para el dispositivo. Los secretos de Apple nunca deben subirse al repositorio.

Si deseas usar una herramienta de terceros, consulta la [guía oficial de AltStore Classic en Windows](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows). Instala AltServer y configura AltStore con tu propia cuenta. Guarda el IPA en Archivos del iPhone y selecciónalo desde My Apps en AltStore. Con una cuenta gratuita, renueva la firma antes de que transcurran siete días. Para acceder a los datos usa la misma cuenta de Jon Contabilidad que en la web.

## Probar en la computadora

Se requiere Node.js 24 y pnpm 11. Desde la raíz del proyecto ejecuta

```sh
pnpm install --frozen-lockfile
pnpm run build
node --test
node server.js
```

Abre [Jon Contabilidad](http://127.0.0.1:3045) y elige **Probar sin conexión**. La demostración de la interfaz se mantiene en memoria. Para conservar movimientos, elige **Registrarme**. Cada correo tiene su propio libro y puede iniciar sesión desde varios dispositivos. Usa el botón de sincronización para volver a consultar los datos.

## Recorrido

1. En **Red**, crea un cliente o proveedor. Puedes editar el contacto y abrir su historial.
2. En **Cuentas**, revisa el plan inicial. Los códigos comienzan con 1 para activos, 2 para pasivos, 3 para patrimonio, 4 para ingresos y 5 para gastos.
3. Registra una venta a crédito por 100 USD vinculada al cliente. Selecciona después **Cobro** por 40 USD con el mismo contacto. La cuenta 1201 mostrará 60 USD pendientes y el ingreso seguirá siendo de 100 USD.
4. En **Diario**, busca por concepto, código o contacto. La flecha de reversión crea un asiento inverso sin borrar el original. La web permite exportar la selección a CSV.
5. En **Informes**, selecciona un mes. El estado de resultados solo incluye ese mes. El balance general y el de comprobación acumulan hasta su cierre. El resumen de caja y banco se limita a 1101 y 1102. Las tarjetas de cobro y pago usan 1201 y 2101. Para saldos por contacto hay que asociarlo tanto al cargo como al abono.

## Despliegue HTTPS

[Estado de la API](https://jon-contabilidad.jon-contabilidad.workers.dev/api/v1/health) · [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Límites D1](https://developers.cloudflare.com/d1/platform/pricing/)

El Worker sirve la web y la API. La base D1 conserva un documento por cuenta con control de versión para detectar escrituras simultáneas. Esta versión de prueba limita cada libro a 1,5 MB y cada sesión a ocho horas. El registro requiere invitación. El navegador deriva la credencial con PBKDF2-SHA256 y el servidor comprueba un HMAC con secreto privado. No registres la credencial derivada en logs. En la nube, la demostración funciona directamente en el dispositivo.

Para volver a desplegar desde el equipo configurado, ejecuta `pnpm run build` y `pnpm exec wrangler deploy --config wrangler.local.jsonc` con la cuenta autorizada. Los secretos existentes se conservan. En un equipo nuevo copia wrangler.jsonc a wrangler.local.jsonc y sustituye el ID ficticio por el ID de la base existente. No regeneres JON_PEPPER al actualizar porque impediría verificar las contraseñas existentes. Una instalación nueva requiere crear la base, ejecutar cloud/schema.sql y configurar JON_INVITE y JON_PEPPER como secretos de Workers. Conserva los secretos en un gestor seguro.

## API y red local

El servidor escucha en la interfaz local. Para conectar teléfonos, configura un proxy HTTPS que preserve Host hacia 127.0.0.1:3045 y define JON_ORIGIN en .env con el origen HTTPS sin barra final. La misma URL debe ser accesible desde los dispositivos. Esta configuración local es independiente de la URL de Cloudflare. Puedes indicar el origen en la pantalla móvil o fijarlo con VITE_API_ORIGIN antes de compilar. Nunca guardes contraseñas en variables VITE. El prefijo /api/v1 se añade automáticamente.

Los POST reciben JSON. Registro, inicio de sesión y demostración devuelven un token que se envía en Authorization con esquema Bearer. Las sesiones duran ocho horas. La web guarda el token en sessionStorage y la versión móvil lo conserva solo en memoria. Los datos se actualizan al guardar o sincronizar. Se requiere conexión con el servidor.

| Método | Ruta bajo /api/v1 | Datos |
| --- | --- | --- |
| POST | /register | name, email, password de 12 a 128 caracteres |
| POST | /login | email, password |
| POST | /demo | Objeto vacío |
| GET | /ledger | Cuentas, contactos y diario propios |
| POST | /accounts | code y name |
| POST | /contacts | name, kind (Cliente o Proveedor), info e id opcional para editar |
| POST | /entries | request UUID, date en AAAA-MM-DD, note, debit, credit, cents y contact opcional |
| POST | /entries | Para revertir, envía request nuevo, date y reversal con el identificador original |
| POST | /logout | Objeto vacío |

El importe es un entero en centavos compartido entre debe y haber. La clave request permite reintentar el mismo movimiento sin duplicarlo. Cada asiento admite dos cuentas. Para probar el servidor se usa SQLite en memoria.

## Proyectos móviles

La interfaz es React web empaquetada con [Capacitor](https://capacitorjs.com/docs/getting-started). El identificador es com.jonathancabrera.contabilidad.

- En Windows, ejecuta `pnpm run sync` para compilar, sincronizar Android y copiar recursos web a iOS. Abre Android Studio con `pnpm exec cap open android`.
- Para apuntar al servicio publicado define VITE_API_ORIGIN=https://jon-contabilidad.jon-contabilidad.workers.dev en .env antes de compilar. En macOS, ejecuta `pnpm run sync:ios` para actualizar también la dependencia Swift de Capacitor. Continúa con `pnpm exec cap open ios`, selecciona el equipo de firma y prueba en Xcode.
- Para cada dispositivo, inicia sesión en la misma cuenta utilizando únicamente un servidor de confianza. La carpeta dist se genera al compilar. No se incluyen instaladores firmados ni claves de firma.

## Alcance

Versión para pruebas de gestión interna con un libro por usuario. Sin conciliación bancaria automática, facturación fiscal, cálculo tributario, cierres bloqueados ni permisos multiusuario en una misma empresa. La fecha predeterminada usa UTC−5. El catálogo y el diario se cargan completos. Antes de usar datos reales revisa el plan de cuentas con tu contador, restringe el registro, configura copias de seguridad de SQLite y prueba la restauración. La exportación CSV del diario no es una copia completa.

---

[Jonathan Cabrera](https://github.com/Jonathan-stack-eng) · [LinkedIn](https://www.linkedin.com/in/jonathan-cabrera-16b753243/)
