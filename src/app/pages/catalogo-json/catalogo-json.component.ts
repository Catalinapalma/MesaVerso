import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { JuegoTarjetaComponent } from '../../components/juego-tarjeta/juego-tarjeta.component';
import { CartaExterna } from '../../models/datos-json';
import { Juego } from '../../models/juego';
import { validarUrlRemota } from '../../models/validar-json';
import { JsonService } from '../../services/json.service';

/** S7 · Demostración de cuatro fuentes de datos: JSON interno, GitHub Pages,
 * PokéAPI y JSON Server. No modifica ni alimenta el carrito del catálogo operativo. */
@Component({
  selector: 'app-catalogo-json',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, JuegoTarjetaComponent],
  templateUrl: './catalogo-json.component.html'
})
export class CatalogoJsonComponent {
  private readonly json = inject(JsonService);

  readonly juegos = signal<Juego[]>([]);
  readonly carta = signal<CartaExterna | null>(null);
  readonly fuente = signal('');
  readonly url = signal('');
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly consultado = signal(false);
  /** URL de Pages escrita por la persona (ej.: https://usuario.github.io/catalogo-json/juegos.json). */
  urlRemota = '';

  readonly totalStock = computed(() => this.juegos().reduce((suma, j) => suma + j.stock, 0));
  readonly enOferta = computed(() => this.juegos().filter(j => j.precioOferta !== null).length);

  /** Primera fuente: archivo interno servido por Angular. */
  cargarLocal(): void {
    this.consultar('JSON interno', this.json.urlJuegos, this.json.obtenerJuegos());
  }

  /** Segunda fuente: el mismo catálogo publicado en GitHub Pages. */
  cargarRemoto(): void {
    if (this.cargando()) return;
    try {
      const url = validarUrlRemota(this.urlRemota);
      this.consultar('GitHub Pages', url, this.json.obtenerJuegosRemoto(url));
    } catch {
      this.reiniciar('GitHub Pages', '');
      this.error.set('Ingresa una URL HTTPS válida de juegos.json.');
    }
  }

  /** Cuarta fuente: JSON Server local o el backend del contenedor. */
  cargarJsonServer(): void {
    this.consultar('JSON Server', this.json.urlApi, this.json.obtenerJuegosApi());
  }

  /** Tercera fuente: API externa. Entrega una carta aleatoria, no juegos de MesaVerso. */
  cargarApiExterna(): void {
    if (this.cargando()) return;
    const id = Math.floor(Math.random() * 151) + 1;
    this.reiniciar('API externa', `${this.json.urlCartas}/${id}`);
    this.cargando.set(true);
    this.json.obtenerCarta(id).subscribe({
      next: c => { this.carta.set(c); this.cargando.set(false); },
      error: error => this.fallar(error)
    });
  }

  /** Limpia el estado para que no se confundan datos de la fuente anterior con la nueva. */
  private reiniciar(fuente: string, url: string): void {
    this.fuente.set(fuente);
    this.url.set(url);
    this.error.set('');
    this.juegos.set([]);
    this.carta.set(null);
    this.consultado.set(true);
  }

  private fallar(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      this.error.set(this.fuente() === 'JSON Server'
        ? 'No se pudo conectar con JSON Server. Verifica que el backend esté disponible.'
        : 'No se pudo conectar con la fuente externa. Revisa tu conexión.');
    } else if (error instanceof HttpErrorResponse && error.status === 200) {
      this.error.set('La fuente devolvió JSON inválido o con un formato inesperado.');
    } else if (error instanceof HttpErrorResponse) {
      this.error.set(`La fuente respondió con HTTP ${error.status}.`);
    } else if (error instanceof Error) {
      this.error.set(`No se pudo procesar la respuesta: ${error.message}`);
    } else {
      this.error.set('No se pudo obtener la información de la fuente.');
    }
    this.cargando.set(false);
  }

  /** Misma lógica de carga/éxito/error para las fuentes que entregan juegos. */
  private consultar(fuente: string, url: string, peticion: Observable<Juego[]>): void {
    if (this.cargando()) return;
    this.reiniciar(fuente, url);
    this.cargando.set(true);
    peticion.subscribe({
      next: datos => { this.juegos.set(datos); this.cargando.set(false); },
      error: error => this.fallar(error)
    });
  }
}
