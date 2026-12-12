import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CarritoService } from '../../services/carrito.service';
import { CatalogoService } from '../../services/catalogo.service';
import { PersonasService } from '../../services/personas.service';
import { SesionService } from '../../services/sesion.service';

/**
 * S5 · Datos de pago con FORMULARIO REACTIVO. El medio de pago es obligatorio;
 * la dirección de despacho es opcional. El pago sigue siendo simulado.
 * La compra delega al servicio la validación y actualización remota del inventario.
 */
@Component({
  selector: 'app-carrito',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './carrito.component.html'
})
export class CarritoComponent implements OnInit {
  readonly carrito = inject(CarritoService);
  readonly catalogo = inject(CatalogoService);
  readonly sesion = inject(SesionService);
  private readonly fb = inject(FormBuilder);
  private readonly personas = inject(PersonasService);
  private readonly router = inject(Router);
  mensaje = '';
  procesandoPago = false;

  readonly formulario = this.fb.nonNullable.group({
    despacho: [''],
    pago: ['Débito (simulado)', [Validators.required]]
  });

  /** Rellena el campo de despacho con la dirección guardada en el perfil. */
  ngOnInit(): void {
    this.formulario.patchValue({ despacho: this.personas.perfil(this.sesion.correo).direccion });
  }

  /** Aumenta o disminuye la cantidad de un juego en el carrito.
   * @param id Identificador del juego.
   * @param delta +1 o -1.
   * @returns Nada. */
  cambiar(id: number, delta: number): void { this.carrito.cambiar(id, delta); }
  /** Quita un juego del carrito.
   * @param id Identificador del juego.
   * @returns Nada. */
  quitar(id: number): void { this.carrito.quitar(id); }
  /** Deja el carrito sin juegos.
   * @returns Nada. */
  vaciar(): void { this.carrito.vaciar(); }

  /**
   * Valida el formulario, inicia la confirmación y navega al finalizar. Mientras
   * espera mantiene `procesandoPago` activo; los errores del catálogo o del pedido
   * se muestran en la página y el indicador se libera en todos los casos.
   * @returns Promesa que termina cuando se confirma el pedido o se muestra el error.
   */
  async pagar(): Promise<void> {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) { this.mensaje = 'Selecciona un medio de pago.'; return; }
    const { despacho, pago } = this.formulario.getRawValue();
    this.mensaje = '';
    this.procesandoPago = true;
    try {
      await this.carrito.confirmar(this.sesion.correo, despacho, pago);
      await this.router.navigateByUrl('/confirmacion');
    } catch (error) {
      this.mensaje = error instanceof Error ? error.message : 'No se pudo confirmar la compra.';
    } finally {
      this.procesandoPago = false;
    }
  }
}
