import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { imagenOpcionalValida, mensajeError, noSoloEspacios, ofertaMenorQueNormal, precioEnteroPositivo, stockEnteroNoNegativo } from '../../validadores';
import { IMAGEN_JUEGO_PREDETERMINADA, Juego } from '../../models/juego';
import { Cliente, Usuario } from '../../models/usuario';
import { Pedido } from '../../models/pedido';
import { CatalogoService } from '../../services/catalogo.service';
import { PedidosService } from '../../services/pedidos.service';
import { PersonasService } from '../../services/personas.service';
import { SesionService } from '../../services/sesion.service';
import { StorageService } from '../../services/storage.service';

/**
 * S4 · Panel del administrador con pestañas. Cada pestaña es un bloque *ngIf;
 * cada tabla es un *ngFor. Los mantenedores de S3 (crear, editar, eliminar) se conservan.
 * Este panel administra productos, inventario, clientes, usuarios y pedidos.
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
  private readonly pedidosSrv = inject(PedidosService);
  private readonly storage = inject(StorageService);

  vista: 'productos' | 'clientes' | 'usuarios' | 'pedidos' = 'productos';
  clientes: Cliente[] = [];
  usuarios: Usuario[] = [];
  pedidos: Pedido[] = [];
  mensaje = '';
  error = '';
  guardando = false;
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

  /** Elimina un juego del catálogo mediante DELETE.
   * @param id Identificador del juego.
   * @returns Nada; informa éxito solo después de la respuesta HTTP.
   * Si falla, presenta el error y recarga el catálogo. */
  eliminarJuego(id: number): void {
    this.mensaje = '';
    this.error = '';
    this.guardando = true;
    this.catalogo.eliminar(id).subscribe({
      next: () => { this.mensaje = 'Juego eliminado del catálogo.'; },
      error: error => {
        this.guardando = false;
        this.error = this.mensajeDeError(error);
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

  /** Elimina la ficha de un cliente.
   * @param id Identificador del cliente.
   * @returns Nada; refresca la tabla. */
  eliminarCliente(id: number): void { this.personas.eliminarCliente(id); this.refrescar(); }

  /** Elimina una ficha de usuario (el administrador no puede eliminarse).
   * @param id Identificador del usuario.
   * @returns Nada; refresca la tabla. */
  eliminarUsuario(id: number): void { this.personas.eliminarUsuario(id); this.refrescar(); }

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
