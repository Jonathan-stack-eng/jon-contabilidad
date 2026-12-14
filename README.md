# Jon Contabilidad

Aplicación de Jonathan Cabrera para gestionar las cuentas de un negocio en USD. La web en React y los proyectos de Capacitor para Android e iOS utilizan una API Node.js con SQLite. Este repositorio privado es independiente de la tienda y del servicio de pagos.

## Probar en la computadora

Se requiere Node.js 24 y pnpm 11. Desde la raíz del proyecto ejecuta

```sh
pnpm install --frozen-lockfile
pnpm run build
node --test
node server.js
```

Abre [Jon Contabilidad](http://127.0.0.1:3045) y elige **Explorar con datos de ejemplo**. Cada demostración crea un negocio temporal aislado. Al cerrar sesión, el servidor elimina sus datos. Para conservar movimientos, elige **Registrarme**. Cada correo tiene su propio libro y puede iniciar sesión desde varios dispositivos. Usa el botón de sincronización para volver a consultar los datos.

## Recorrido

1. En **Red**, crea un cliente o proveedor. Puedes editar el contacto y abrir su historial.
2. En **Cuentas**, revisa el plan inicial. Los códigos comienzan con 1 para activos, 2 para pasivos, 3 para patrimonio, 4 para ingresos y 5 para gastos.
3. Registra una venta a crédito por 100 USD vinculada al cliente. Selecciona después **Cobro** por 40 USD con el mismo contacto. La cuenta 1201 mostrará 60 USD pendientes y el ingreso seguirá siendo de 100 USD.
4. En **Diario**, busca por concepto, código o contacto. La flecha de reversión crea un asiento inverso sin borrar el original. La web permite exportar la selección a CSV.
5. En **Informes**, selecciona un mes. El estado de resultados solo incluye ese mes. El balance general y el de comprobación acumulan hasta su cierre. El resumen de caja y banco se limita a 1101 y 1102. Las tarjetas de cobro y pago usan 1201 y 2101. Para saldos por contacto hay que asociarlo tanto al cargo como al abono.

## API y red

El servidor escucha en la interfaz local. Para conectar teléfonos, configura un proxy HTTPS que preserve Host hacia 127.0.0.1:3045 y define JON_ORIGIN en .env con el origen HTTPS sin barra final. La misma URL debe ser accesible desde los dispositivos. No se incluye alojamiento. Puedes indicar el origen en la pantalla móvil o fijarlo con VITE_API_ORIGIN antes de compilar. Nunca guardes contraseñas en variables VITE. El prefijo /api/v1 se añade automáticamente.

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
- En macOS, ejecuta `pnpm run sync:ios` para actualizar también la dependencia Swift de Capacitor. Continúa con `pnpm exec cap open ios`, selecciona el equipo de firma y prueba en Xcode.
- Para cada dispositivo, inicia sesión en la misma cuenta utilizando únicamente un servidor de confianza. La carpeta dist se genera al compilar. No se incluyen instaladores firmados ni claves de firma.

## Alcance

Versión para pruebas de gestión interna con un libro por usuario. Sin conciliación bancaria automática, facturación fiscal, cálculo tributario, cierres bloqueados ni permisos multiusuario en una misma empresa. La fecha predeterminada usa UTC−5. El catálogo y el diario se cargan completos. Antes de usar datos reales revisa el plan de cuentas con tu contador, restringe el registro, configura copias de seguridad de SQLite y prueba la restauración. La exportación CSV del diario no es una copia completa.
