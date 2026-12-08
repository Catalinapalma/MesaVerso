import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { JuegoTarjetaComponent } from '../../components/juego-tarjeta/juego-tarjeta.component';
import { CartaExterna } from '../../models/datos-json';
import { Juego } from '../../models/juego';
import { validarUrlRemota } from '../../models/validar-json';
import { CarritoService } from '../../services/carrito.service';
import { JsonService } from '../../services/json.service';
import { SesionService } from '../../services/sesion.service';

/** S7 · Catálogo de juegos leído desde JSON. Tres fuentes:
 * 1) JSON interno (assets), 2) el mismo JSON publicado en GitHub Pages, 3) una API externa pública.
 * Las dos primeras entregan Juego[] (mismo contrato); la tercera entrega otra forma de datos.
 * La evidencia se comprueba en F12 → Network. */
@Component({
  selector: 'app-catalogo-json',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, JuegoTarjetaComponent],
  templateUrl: './catalogo-json.component.html'
})
export class CatalogoJsonComponent {
  private readonly json = inject(JsonService);
  private readonly carrito = inject(CarritoService);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);

  readonly juegos = signal<Juego[]>([]);
  readonly carta = signal<CartaExterna | null>(null);
  readonly fuente = signal('');
  readonly url = signal('');
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly consultado = signal(false);
  readonly aviso = signal('');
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

  /** Cuarta fuente: JSON Server. Requiere tener corriendo `npm run api` en otra terminal. */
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
      error: () => this.fallar()
    });
  }

  /** Agrega al carrito igual que en Ofertas: solo clientes con sesión iniciada.
   * @param id Identificador del juego. */
  agregar(id: number): void {
    if (!this.sesion.esCliente) { this.router.navigateByUrl('/login'); return; }
    this.aviso.set(this.carrito.agregar(id) ? 'Juego agregado al carrito de demostración.' : 'Sin stock disponible.');
  }

  /** Limpia el estado para que no se confundan datos de la fuente anterior con la nueva. */
  private reiniciar(fuente: string, url: string): void {
    this.fuente.set(fuente);
    this.url.set(url);
    this.error.set('');
    this.aviso.set('');
    this.juegos.set([]);
    this.carta.set(null);
    this.consultado.set(true);
  }

  private fallar(): void {
    this.error.set(this.fuente() === 'JSON Server'
      ? 'No se pudo conectar con JSON Server. ¿Está corriendo npm run api en otra terminal?'
      : 'No se pudo obtener la información. Revisa la URL y la pestaña Network.');
    this.cargando.set(false);
  }

  /** Misma lógica de carga/éxito/error para las fuentes que entregan juegos. */
  private consultar(fuente: string, url: string, peticion: Observable<Juego[]>): void {
    if (this.cargando()) return;
    this.reiniciar(fuente, url);
    this.cargando.set(true);
    peticion.subscribe({
      next: datos => { this.juegos.set(datos); this.cargando.set(false); },
      error: () => this.fallar()
    });
  }
}
