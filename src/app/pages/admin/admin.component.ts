import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { mensajeError, ofertaMenorQueNormal } from '../../validadores';
import { Juego } from '../../models/juego';
import { Cliente, Usuario } from '../../models/usuario';
import { Pedido } from '../../models/pedido';
import { CatalogoService } from '../../services/catalogo.service';
import { PedidosService } from '../../services/pedidos.service';
import { PersonasService } from '../../services/personas.service';
import { SesionService } from '../../services/sesion.service';
import { StorageService } from '../../services/storage.service';

/** S4 · Panel del administrador con pestañas. Cada pestaña es un bloque *ngIf;
 * cada tabla es un *ngFor. Los mantenedores de S3 (crear, editar, eliminar) se conservan. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin.component.html'
})
export class AdminComponent implements OnInit {
  readonly catalogo = inject(CatalogoService);
  readonly sesion = inject(SesionService);
  private readonly personas = inject(PersonasService);
  private readonly pedidosSrv = inject(PedidosService);
  private readonly storage = inject(StorageService);

  vista: 'productos' | 'clientes' | 'usuarios' | 'pedidos' = 'productos';
  productos: Juego[] = [];
  clientes: Cliente[] = [];
  usuarios: Usuario[] = [];
  pedidos: Pedido[] = [];
  mensaje = '';
  /** ID del juego que se está editando; null cuando se agrega uno nuevo. */
  editandoId: number | null = null;

  private readonly fb = inject(FormBuilder);

  /** S5 · Formulario reactivo del producto nuevo. El precio de oferta es opcional,
   * pero si existe debe ser menor que el precio normal (validador de grupo). */
  readonly formulario = this.fb.nonNullable.group({
    nombre: ['', [Validators.required]],
    categoria: ['Estrategia', [Validators.required]],
    precio: [0, [Validators.required, Validators.min(1)]],
    precioOferta: [''],
    stock: [0, [Validators.required, Validators.min(0)]],
    imagen: ['img/catan.png', [Validators.required]],
    descripcion: ['', [Validators.required]]
  }, { validators: ofertaMenorQueNormal });

  /** Devuelve el mensaje de error de un campo, o cadena vacía si no hay error que mostrar.
   * @param campo Nombre del control dentro del formulario.
   * @param etiqueta Texto que aparece en el mensaje.
   * @returns Mensaje de error o cadena vacía. */
  mensajeDe(campo: string, etiqueta: string): string {
    return mensajeError(this.formulario.get(campo), etiqueta);
  }

  /** Carga los datos al entrar al panel. */
  ngOnInit(): void { this.refrescar(); }

  /** Vuelve a leer productos, clientes, usuarios y pedidos desde el almacenamiento local.
   * @returns Nada; actualiza las listas de la pantalla. */
  refrescar(): void {
    this.productos = this.catalogo.todos();
    this.clientes = this.personas.clientes();
    this.usuarios = this.personas.usuarios();
    this.pedidos = this.pedidosSrv.todos();
  }

  /** Cambia la pestaña visible del panel.
   * @param v Pestaña elegida.
   * @returns Nada; limpia el mensaje anterior. */
  cambiarVista(v: 'productos' | 'clientes' | 'usuarios' | 'pedidos'): void { this.vista = v; this.mensaje = ''; }

  /** Suma o resta unidades al stock de un juego.
   * @param juego Juego a modificar.
   * @param delta Unidades a sumar (negativo para restar).
   * @returns Nada; guarda el cambio y refresca la tabla. */
  stock(juego: Juego, delta: number): void { this.catalogo.ajustarStock(juego.id, delta); this.refrescar(); }

  /** Elimina un juego del catálogo.
   * @param id Identificador del juego.
   * @returns Nada; refresca la tabla. */
  eliminarJuego(id: number): void { this.catalogo.eliminar(id); this.refrescar(); }

  /** Evento Enviar del producto: valida y, si todo está bien, guarda el juego. */
  guardarJuego(): void {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      this.mensaje = 'Revisa los datos del juego: hay campos obligatorios o valores incorrectos.';
      return;
    }
    const v = this.formulario.getRawValue();
    const oferta = String(v.precioOferta).trim();
    this.catalogo.guardar({
      ...(this.editandoId !== null ? { id: this.editandoId } : {}),
      nombre: v.nombre,
      categoria: v.categoria,
      precio: Number(v.precio),
      precioOferta: oferta === '' ? null : Number(oferta),
      stock: Number(v.stock),
      imagen: v.imagen,
      descripcion: v.descripcion
    });
    this.mensaje = this.editandoId !== null ? 'Juego actualizado.' : 'Juego guardado en la lista de demostración.';
    this.limpiarJuego();
    this.refrescar();
  }

  /** Carga un juego existente en el formulario para modificarlo.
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
   * @returns Nada; muestra un mensaje de confirmación. */
  restablecer(): void {
    this.storage.restablecer();
    this.mensaje = 'Datos de demostración restablecidos.';
    this.refrescar();
  }
}
