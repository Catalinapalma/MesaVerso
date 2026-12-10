import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { JuegoTarjetaComponent } from '../../components/juego-tarjeta/juego-tarjeta.component';
import { CarritoService } from '../../services/carrito.service';
import { CatalogoService } from '../../services/catalogo.service';
import { SesionService } from '../../services/sesion.service';

/** S4 · Portada, con la misma estructura de la versión S3.
 * Los bloques se generan con *ngIf y *ngFor a partir de los datos del catálogo. */
@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [CommonModule, RouterLink, JuegoTarjetaComponent],
  templateUrl: './inicio.component.html'
})
export class InicioComponent {
  readonly catalogo = inject(CatalogoService);
  readonly sesion = inject(SesionService);
  private readonly carrito = inject(CarritoService);
  private readonly router = inject(Router);

  /** Juego destacado de la portada (Catan, como en S3). */
  readonly destacado = computed(() => this.catalogo.porId(1));
  /** Tres ofertas para la sección "Ofertas especiales". */
  readonly ofertas = computed(() => this.catalogo.ofertas().slice(0, 3));

  /** Juego sugerido al presionar "Sugerir un juego" (null hasta presionar). */
  private readonly sugerenciaId = signal<number | null>(null);
  readonly sugerencia = computed(() => {
    const id = this.sugerenciaId();
    return id === null ? null : this.catalogo.porId(id) ?? null;
  });

  /** Elige al azar un juego con stock disponible. Math.random() sirve solo para la demo. */
  sugerir(): void {
    const disponibles = this.catalogo.todos().filter(j => j.stock > 0);
    this.sugerenciaId.set(disponibles.length
      ? disponibles[Math.floor(Math.random() * disponibles.length)].id
      : null);
  }

  quitarSugerencia(): void { this.sugerenciaId.set(null); }

  /** Solo un cliente puede agregar al carrito; los demás van a ingresar. */
  agregar(id: number): void {
    if (!this.sesion.esCliente) { this.router.navigateByUrl('/login'); return; }
    this.carrito.agregar(id);
  }
}
