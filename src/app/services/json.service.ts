import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, timeout } from 'rxjs';
import { Juego } from '../models/juego';
import { CartaExterna } from '../models/datos-json';
import { leerCarta, validarJuegos } from '../models/validar-json';
import { API_JUEGOS_URL } from '../config/api.config';

/** S7 · Único lugar que conoce las URL de los datos externos. Los componentes solo se suscriben.
 * Cada método hace un GET con HttpClient y devuelve un Observable (la respuesta llega después). */
@Injectable({ providedIn: 'root' })
export class JsonService {
  private readonly http = inject(HttpClient);

  /** Ruta relativa: el archivo vive en public/assets/data y se sirve junto con la app. */
  readonly urlJuegos = 'assets/data/juegos.json';
  /** Ruta relativa al catálogo JSON Server, compartida con el catálogo operativo. */
  readonly urlApi = API_JUEGOS_URL;
  /** API pública externa (solo lectura): PokéAPI, usada como "carta del día". */
  readonly urlCartas = 'https://pokeapi.co/api/v2/pokemon';

  /** GET de juegos.json (JSON interno, solo lectura).
   * @returns Observable con la lista de juegos validada. */
  obtenerJuegos(): Observable<Juego[]> {
    return this.http.get<unknown>(this.urlJuegos).pipe(timeout(10000), map(validarJuegos));
  }

  /** Mismo contrato que el JSON interno, pero publicado en GitHub Pages.
   * @param url URL https pública del archivo juegos.json.
   * @returns Observable con la lista de juegos validada. */
  obtenerJuegosRemoto(url: string): Observable<Juego[]> {
    return this.http.get<unknown>(url).pipe(timeout(10000), map(validarJuegos));
  }

  /** GET demostrativo a la API propia (JSON Server), con el contrato Juego.
   * @returns Observable con la lista de juegos validada. */
  obtenerJuegosApi(): Observable<Juego[]> {
    return this.http.get<unknown>(this.urlApi).pipe(timeout(10000), map(validarJuegos));
  }

  /** GET a la API externa y transformación con map.
   * @param id Número de la carta (1 a 151).
   * @returns Observable con la carta (nombre e imagen). */
  obtenerCarta(id: number): Observable<CartaExterna> {
    return this.http.get<unknown>(`${this.urlCartas}/${id}`).pipe(timeout(10000), map(leerCarta));
  }
}
