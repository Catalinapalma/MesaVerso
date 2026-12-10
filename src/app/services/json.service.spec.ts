import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { JsonService } from './json.service';
import { validarJuegos, validarUrlRemota } from '../models/validar-json';

const JUEGO = { id: 1, nombre: 'Catan', categoria: 'Estrategia', precio: 34990, precioOferta: 27992, stock: 8, imagen: 'img/catan.png', descripcion: 'Comercia y construye.' };

describe('JsonService · consumo de JSON (S7)', () => {
  let servicio: JsonService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(JsonService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('obtenerJuegos hace un GET al JSON interno y devuelve la lista', () => {
    let nombres: string[] = [];
    servicio.obtenerJuegos().subscribe(j => nombres = j.map(x => x.nombre));
    const req = http.expectOne('assets/data/juegos.json');
    expect(req.request.method).toBe('GET');
    req.flush([JUEGO]);
    expect(nombres).toEqual(['Catan']);
  });

  it('obtenerJuegosRemoto hace GET a la URL publicada en GitHub Pages', () => {
    let n = -1;
    servicio.obtenerJuegosRemoto('https://usuaria.github.io/catalogo-json/juegos.json').subscribe(j => n = j.length);
    const req = http.expectOne('https://usuaria.github.io/catalogo-json/juegos.json');
    expect(req.request.method).toBe('GET');
    req.flush([]);
    expect(n).toBe(0);
  });

  it('obtenerJuegosApi usa la ruta relativa del proxy para JSON Server', () => {
    let n = 0;
    servicio.obtenerJuegosApi().subscribe(j => n = j.length);
    const req = http.expectOne('/api/juegos');
    expect(req.request.method).toBe('GET');
    req.flush([JUEGO]);
    expect(n).toBe(1);
  });

  it('rechaza un juego con la oferta mayor que el precio normal', () => {
    expect(() => validarJuegos([{ ...JUEGO, precioOferta: 99999 }])).toThrowError(/formato/);
  });

  it('rechaza si la raíz no es una lista', () => {
    let error: Error | undefined;
    servicio.obtenerJuegos().subscribe({ error: e => error = e });
    http.expectOne('assets/data/juegos.json').flush({ id: 1 });
    expect(error).toBeDefined();
  });

  it('rechaza identificadores duplicados y stock no entero', () => {
    expect(() => validarJuegos([JUEGO, { ...JUEGO }])).toThrowError(/duplicado/);
    expect(() => validarJuegos([{ ...JUEGO, stock: 1.5 }])).toThrowError(/stock/);
  });

  it('acepta precioOferta null (juego sin descuento)', () => {
    expect(validarJuegos([{ ...JUEGO, precioOferta: null }])[0].precioOferta).toBeNull();
  });

  it('validarUrlRemota acepta https y rechaza http o texto suelto', () => {
    expect(validarUrlRemota(' https://a.github.io/x/juegos.json ')).toBe('https://a.github.io/x/juegos.json');
    expect(() => validarUrlRemota('http://a.github.io/x.json')).toThrow();
    expect(() => validarUrlRemota('hola')).toThrow();
  });

  it('obtenerCarta transforma la respuesta de la API externa a nombre e imagen', () => {
    let nombre = '';
    servicio.obtenerCarta(25).subscribe(c => nombre = c.nombre);
    http.expectOne('https://pokeapi.co/api/v2/pokemon/25').flush({
      id: 25, name: 'pikachu', sprites: { front_default: 'https://img/p.png', other: {} }
    });
    expect(nombre).toBe('pikachu');
  });
});
