import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { imagenOpcionalValida, mensajeError, noSoloEspacios, ofertaMenorQueNormal, precioEnteroPositivo, stockEnteroNoNegativo } from '../../validadores';
import { IMAGEN_JUEGO_PREDETERMINADA, Juego } from '../../models/juego';
import { Cliente, Usuario } from '../../models/usuario';
import { Pedido } from '../../models/pedido';
import { CatalogoService } from '../../services/catalogo.service';
import { CuentasService } from '../../services/cuentas.service';
import { PedidosService } from '../../services/pedidos.service';
import { PersonasService } from '../../services/personas.service';
import { SesionService } from '../../services/sesion.service';
import { StorageService } from '../../services/storage.service';

/**
 * S4 · Panel del administrador con pestañas. Cada pestaña es un bloque *ngIf;
 * cada tabla es un *ngFor. Los mantenedores de S3 (crear, editar, eliminar) se conservan.
 * Este panel administra productos, inventario, clientes, usuarios y pedidos.
 * Las eliminaciones destructivas usan confirmación modal: el producto conserva el
 * flujo DELETE existente y la cuenta elimina sus fichas, cuenta y carrito.
 * Las escrituras del catálogo esperan la confirmación de JSON Server y muestran
 * estados de carga o errores sin cambiar el diseño de las pestañas.
 */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin.component.html'
})
export class AdminComponent implements OnInit {
  readonly catalogo = inject(CatalogoService);
  readonly productos = this.catalogo.juegos;
  readonly sesion = inject(SesionService);
  private readonly personas = inject(PersonasService);
  private readonly cuentas = inject(CuentasService);
  private readonly pedidosSrv = inject(PedidosService);
  private readonly storage = inject(StorageService);

  vista: 'productos' | 'clientes' | 'usuarios' | 'pedidos' = 'productos';
  clientes: Cliente[] = [];
  usuarios: Usuario[] = [];
  pedidos: Pedido[] = [];
  mensaje = '';
  error = '';
  guardando = false;
  /** Producto seleccionado para pedir confirmación antes de eliminarlo. */
  juegoPendienteEliminar: Juego | null = null;
  /** Indica si la eliminación confirmada está esperando la respuesta de JSON Server. */
  modalEliminando = false;
  /** Error mostrado dentro del modal para permitir reintentar la eliminación. */
  modalError = '';
  /** Cuenta seleccionada para confirmar su eliminación completa. */
  cuentaPendienteEliminar: { correo: string; nombre: string } | null = null;
  /** Indica si la eliminación de cuenta está procesándose. */
  modalCuentaEliminando = false;
  /** Error mostrado dentro del modal de cuenta. */
  modalCuentaError = '';
  /** ID del juego que se está editando; null cuando se agrega uno nuevo. */
  editandoId: number | null = null;

  private readonly fb = inject(FormBuilder);

  /**
   * S5 · Formulario reactivo del producto nuevo. El precio de oferta es opcional,
   * pero si existe debe ser menor que el precio normal (validador de grupo).
   * También se utiliza para edición y mantiene las validaciones de sus campos.
   */
  readonly formulario = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, noSoloEspacios]],
    categoria: ['Estrategia', [Validators.required]],
    precio: [0, [Validators.required, Validators.min(1), precioEnteroPositivo]],
    precioOferta: [''],
    stock: [0, [Validators.required, Validators.min(0), stockEnteroNoNegativo]],
    imagen: ['', [imagenOpcionalValida]],
    descripcion: ['', [Validators.required, noSoloEspacios]]
  }, { validators: ofertaMenorQueNormal });

  /**
   * Devuelve el mensaje de validación visible para un campo.
   * @param campo Nombre del control dentro del formulario.
   * @param etiqueta Texto que aparece en el mensaje.
   * @returns Mensaje de error o cadena vacía si el campo aún no debe mostrarlo.
   */
  mensajeDe(campo: string, etiqueta: string): string {
    return mensajeError(this.formulario.get(campo), etiqueta);
  }

  /**
   * URL de la vista previa; usa la imagen local predeterminada cuando el campo está
   * vacío y normaliza las rutas locales para que funcionen desde el panel.
   */
  get vistaPreviaImagen(): string {
    return this.catalogo.imagenUrl(this.formulario.controls.imagen.value || IMAGEN_JUEGO_PREDETERMINADA);
  }

  /** Carga las listas locales al entrar al panel; el catálogo se comparte como Signal. */
  ngOnInit(): void { this.refrescar(); }

  /** Vuelve a leer los datos locales de clientes, usuarios y pedidos.
   * @returns Nada; actualiza las listas de la pantalla. */
  refrescar(): void {
    this.clientes = this.personas.clientes();
    this.usuarios = this.personas.usuarios();
    this.pedidos = this.pedidosSrv.todos();
  }

  /** Cambia la pestaña visible del panel.
   * @param v Pestaña elegida.
   * @returns Nada; limpia el mensaje anterior. */
  cambiarVista(v: 'productos' | 'clientes' | 'usuarios' | 'pedidos'): void { this.vista = v; this.mensaje = ''; }

  /** Suma o resta unidades al stock mediante PUT.
   * @param juego Juego a modificar.
   * @param delta Unidades a sumar (negativo para restar).
   * @returns Nada; actualiza el catálogo cuando el backend confirma el cambio.
   * Si falla, muestra el error y vuelve a consultar el catálogo. */
  stock(juego: Juego, delta: number): void {
    this.mensaje = '';
    this.error = '';
    this.guardando = true;
    this.catalogo.ajustarStock(juego.id, delta).subscribe({
      next: () => { this.mensaje = 'Stock actualizado en JSON Server.'; },
      error: error => {
        this.guardando = false;
        this.error = this.mensajeDeError(error);
        this.recargarCatalogo();
      },
      complete: () => { this.guardando = false; }
    });
  }

  /** Abre la confirmación de eliminación para el juego seleccionado.
   * No inicia ninguna solicitud HTTP.
   * @param juego Producto que se mostrará en el modal.
   * @returns Nada; guarda el producto pendiente y limpia errores anteriores. */
  solicitarEliminarJuego(juego: Juego): void {
    if (this.modalEliminando) return;
    this.juegoPendienteEliminar = juego;
    this.modalError = '';
  }

  /** Cancela la eliminación y cierra el modal sin enviar una solicitud.
   * @returns Nada; solo puede cerrar cuando no hay una eliminación en curso. */
  cancelarEliminarJuego(): void {
    if (this.modalEliminando) return;
    this.juegoPendienteEliminar = null;
    this.modalError = '';
  }

  /** Confirma la eliminación pendiente y ejecuta una única solicitud DELETE.
   * El guardado de estado impide repetir la solicitud mientras está activa.
   * @returns Nada; evita solicitudes duplicadas mientras la petición está activa. */
  confirmarEliminacion(): void {
    if (this.modalEliminando || !this.juegoPendienteEliminar) return;
    this.modalEliminando = true;
    this.eliminarJuego(this.juegoPendienteEliminar.id);
  }

  /** Elimina un juego del catálogo mediante DELETE tras la confirmación.
   * @param id Identificador del juego.
   * @returns Nada; informa éxito solo después de la respuesta HTTP.
   * Si falla, presenta el error y recarga el catálogo. */
  eliminarJuego(id: number): void {
    this.mensaje = '';
    this.error = '';
    this.guardando = true;
    this.catalogo.eliminar(id).subscribe({
      next: () => {
        this.mensaje = 'Juego eliminado del catálogo.';
        this.juegoPendienteEliminar = null;
        this.modalEliminando = false;
        this.modalError = '';
      },
      error: error => {
        this.guardando = false;
        this.error = this.mensajeDeError(error);
        this.modalEliminando = false;
        this.modalError = `No se pudo eliminar el producto. ${this.mensajeDeError(error)} Puedes intentarlo nuevamente.`;
        this.recargarCatalogo();
      },
      complete: () => { this.guardando = false; }
    });
  }

  /**
   * Evento Enviar del producto: valida y espera la respuesta POST o PUT. El campo
   * de oferta vacío (incluido el `null` que puede producir el input
   * numérico) se normaliza a `null`; una imagen vacía usa el recurso predeterminado.
   * El éxito solo se muestra después de la respuesta y los errores se presentan en
   * el panel mientras se recarga el catálogo.
   */
  guardarJuego(): void {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      this.mensaje = 'Revisa los datos del juego: hay campos obligatorios o valores incorrectos.';
      return;
    }
    const v = this.formulario.getRawValue();
    const oferta = String(v.precioOferta ?? '').trim();
    const datos = {
      nombre: v.nombre,
      categoria: v.categoria,
      precio: Number(v.precio),
      precioOferta: oferta === '' ? null : Number(oferta),
      stock: Number(v.stock),
      imagen: v.imagen.trim() || IMAGEN_JUEGO_PREDETERMINADA,
      descripcion: v.descripcion
    };
    const editando = this.editandoId;
    this.error = '';
    this.guardando = true;
    const solicitud = editando === null
      ? this.catalogo.crear(datos)
      : this.catalogo.actualizar({ ...datos, id: editando });
    solicitud.subscribe({
      next: () => {
        this.mensaje = editando !== null ? 'Juego actualizado en JSON Server.' : 'Juego creado en JSON Server.';
        this.limpiarJuego();
        this.refrescar();
      },
      error: error => {
        this.guardando = false;
        this.error = this.mensajeDeError(error);
        this.recargarCatalogo();
      },
      complete: () => { this.guardando = false; },
    });
  }

  /** Carga un juego existente en el formulario para modificarlo.
   * El valor `null` de oferta se presenta como campo vacío para mantenerla opcional.
   * @param juego Juego que se quiere editar.
   * @returns Nada; deja el formulario con los datos del juego y guarda su ID. */
  editar(juego: Juego): void {
    this.editandoId = juego.id;
    this.formulario.setValue({
      nombre: juego.nombre,
      categoria: juego.categoria,
      precio: juego.precio,
      precioOferta: juego.precioOferta === null ? '' : String(juego.precioOferta),
      stock: juego.stock,
      imagen: juego.imagen,
      descripcion: juego.descripcion
    });
    this.mensaje = `Editando ${juego.nombre}. Guarda para aplicar los cambios.`;
  }

  /** Evento Limpiar del formulario de producto: vuelve a modo "agregar". */
  limpiarJuego(): void {
    this.editandoId = null;
    this.formulario.reset();
  }

  /** Abre la confirmación de eliminación de la cuenta asociada a un cliente.
   * El cliente y el usuario se eliminan mediante la misma cuenta común.
   * @param id Identificador del cliente.
   * @returns Nada; abre el modal con el correo y nombre del cliente. */
  eliminarCliente(id: number): void {
    const cliente = this.clientes.find(c => c.id === id);
    if (cliente) this.solicitarEliminarCuenta(cliente.correo, cliente.nombre);
  }

  /** Abre la confirmación de eliminación de la cuenta asociada a un usuario.
   * El flujo es común con el mantenedor de clientes.
   * @param id Identificador del usuario.
   * @returns Nada; abre el modal con el correo y nombre del usuario. */
  eliminarUsuario(id: number): void {
    const usuario = this.usuarios.find(u => u.id === id);
    if (usuario) this.solicitarEliminarCuenta(usuario.correo, usuario.nombre);
  }

  /** Selecciona una cuenta para pedir confirmación antes de eliminar sus datos.
   * Protege al administrador activo y normaliza el correo común.
   * @param correo Correo normalizado de la cuenta.
   * @param nombre Nombre visible de la cuenta.
   * @returns Nada; evita abrir el modal si está procesándose. */
  solicitarEliminarCuenta(correo: string, nombre: string): void {
    if (this.modalCuentaEliminando) return;
    const normalizado = correo.trim().toLowerCase();
    if (normalizado === this.sesion.correo.trim().toLowerCase()) {
      this.error = 'No puedes eliminar la cuenta del administrador activo.';
      return;
    }
    this.cuentaPendienteEliminar = { correo: normalizado, nombre };
    this.modalCuentaError = '';
  }

  /** Cancela la eliminación de cuenta sin modificar datos.
   * @returns Nada; solo puede cerrar cuando no hay eliminación en curso. */
  cancelarEliminarCuenta(): void {
    if (this.modalCuentaEliminando) return;
    this.cuentaPendienteEliminar = null;
    this.modalCuentaError = '';
  }

  /** Confirma y ejecuta una única eliminación completa de cuenta.
   * Elimina cuenta, cliente, usuario y carrito, pero conserva pedidos históricos.
   * @returns Nada; conserva pedidos y actualiza las tablas después del éxito. */
  confirmarEliminacionCuenta(): void {
    if (this.modalCuentaEliminando || !this.cuentaPendienteEliminar) return;
    this.modalCuentaEliminando = true;
    this.guardando = true;
    const correo = this.cuentaPendienteEliminar.correo;
    const eliminada = this.cuentas.eliminarCuenta(correo);
    if (!eliminada) {
      this.modalCuentaEliminando = false;
      this.guardando = false;
      this.modalCuentaError = 'No se pudo eliminar la cuenta. La cuenta administrativa está protegida o ya no existe.';
      return;
    }
    this.mensaje = 'Cuenta eliminada. Los pedidos históricos se conservaron.';
    this.cuentaPendienteEliminar = null;
    this.modalCuentaEliminando = false;
    this.modalCuentaError = '';
    this.guardando = false;
    this.refrescar();
  }

  /** Borra los cambios de demostración y vuelve a los datos iniciales.
   * Restaura el catálogo por REST y limpia los datos locales de demostración solo
   * después de que la sincronización del catálogo termina correctamente.
   * @returns Nada; muestra un mensaje de confirmación. */
  restablecer(): void {
    if (!window.confirm('Se restaurarán los productos de JSON Server y se borrarán los datos de demostración locales. ¿Continuar?')) return;
    this.error = '';
    this.guardando = true;
    this.catalogo.restablecerProductos().subscribe({
      next: () => {
        this.storage.restablecer();
        this.mensaje = 'Catálogo y datos locales de demostración restablecidos.';
        this.refrescar();
      },
      error: error => {
        this.guardando = false;
        this.error = `${this.mensajeDeError(error)} Los datos locales no se borraron; revisa el catálogo y vuelve a cargar.`;
        this.recargarCatalogo();
      },
      complete: () => { this.guardando = false; },
    });
  }

  /** Recarga el catálogo compartido después de una operación fallida. */
  private recargarCatalogo(): void {
    this.catalogo.cargar().subscribe({
      error: error => console.error('No se pudo actualizar el catálogo después de un error:', error)
    });
  }

  /** Obtiene un mensaje legible para mostrar un error de operación. */
  private mensajeDeError(error: unknown): string {
    return error instanceof Error ? error.message : 'No se pudo completar la operación del catálogo.';
  }
}
