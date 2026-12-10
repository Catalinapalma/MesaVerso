import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CatalogoService } from './catalogo.service';
import { IMAGEN_JUEGO_PREDETERMINADA, Juego } from '../models/juego';

const JUEGO: Juego = {
  id: 1, nombre: 'Catan', categoria: 'Estrategia', precio: 34990,
  precioOferta: 27992, stock: 8, imagen: 'img/catan.png', descripcion: 'Comercia y construye.'
};

const NUEVO = {
  nombre: 'Juego nuevo', categoria: 'Familiares', precio: 12000,
  precioOferta: null, stock: 4, imagen: 'https://cdn.example.com/uno.png', descripcion: 'Una partida nueva.'
};

describe('CatalogoService · API REST de productos', () => {
  let servicio: CatalogoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    servicio = TestBed.inject(CatalogoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET carga y publica el catálogo validado en el estado compartido', () => {
    servicio.cargar().subscribe();
    const req = http.expectOne('/api/juegos');
    expect(req.request.method).toBe('GET');
    req.flush([JUEGO]);
    expect(servicio.juegos()).toEqual([JUEGO]);
    expect(servicio.total()).toBe(1);
  });

  it('POST crea un producto y solo entonces lo agrega al catálogo', () => {
    let creado: Juego | undefined;
    servicio.crear(NUEVO).subscribe(juego => creado = juego);
    const req = http.expectOne('/api/juegos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(NUEVO);
    req.flush({ ...NUEVO, id: 13 });
    expect(creado?.id).toBe(13);
    expect(servicio.porId(13)?.nombre).toBe('Juego nuevo');
    expect(servicio.porId(13)?.imagen).toBe(NUEVO.imagen);
  });

  it('PUT reemplaza el producto compartido usando el ID de la ruta', () => {
    servicio.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    const actualizado = { ...JUEGO, precio: 35990, precioOferta: null, imagen: 'https://cdn.example.com/catan-nuevo.webp' };
    servicio.actualizar(actualizado).subscribe();
    const req = http.expectOne('/api/juegos/1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.imagen).toBe(actualizado.imagen);
    req.flush(actualizado);
    expect(servicio.porId(1)?.precio).toBe(35990);
    expect(servicio.porId(1)?.imagen).toBe(actualizado.imagen);
  });

  it('DELETE quita el producto del estado después de la respuesta HTTP', () => {
    servicio.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    servicio.eliminar(1).subscribe();
    const req = http.expectOne('/api/juegos/1');
    expect(req.request.method).toBe('DELETE');
    expect(servicio.porId(1)).toEqual(JUEGO);
    req.flush(null);
    expect(servicio.porId(1)).toBeUndefined();
  });

  it('distingue un backend no disponible y no conserva una lista local de respaldo', () => {
    let mensaje = '';
    servicio.cargar().subscribe({ error: error => mensaje = error.message });
    http.expectOne('/api/juegos').error(new ProgressEvent('error'));
    expect(mensaje).toContain('No se pudo conectar');
    expect(servicio.juegos()).toEqual([]);
    expect(servicio.error()).toContain('No se pudo conectar');
  });

  it('rechaza respuestas mal formadas y no actualiza el estado', () => {
    let mensaje = '';
    servicio.cargar().subscribe({ error: error => mensaje = error.message });
    http.expectOne('/api/juegos').flush([{ ...JUEGO, stock: 1.5 }]);
    expect(mensaje).toContain('stock');
    expect(servicio.juegos()).toEqual([]);
  });

  it('informa errores HTTP y conserva el último catálogo confirmado', () => {
    servicio.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    let mensaje = '';
    servicio.actualizar({ ...JUEGO, stock: 7 }).subscribe({ error: error => mensaje = error.message });
    http.expectOne('/api/juegos/1').flush('Error del servidor', { status: 500, statusText: 'Server Error' });
    expect(mensaje).toContain('HTTP 500');
    expect(servicio.porId(1)?.stock).toBe(8);
  });

  it('no agrega un producto al estado si POST responde con error HTTP', () => {
    let mensaje = '';
    servicio.crear(NUEVO).subscribe({ error: error => mensaje = error.message });
    http.expectOne('/api/juegos').flush('Error del servidor', { status: 500, statusText: 'Server Error' });
    expect(mensaje).toContain('HTTP 500');
    expect(servicio.juegos()).toEqual([]);
  });

  it('rechaza POST con stock fraccionario antes de llamar al backend', () => {
    let mensaje = '';
    servicio.crear({ ...NUEVO, stock: 1.5 }).subscribe({ error: error => mensaje = error.message });
    expect(mensaje).toContain('stock');
    http.expectNone('/api/juegos');
  });

  it('usa la imagen local predeterminada para un campo vacío y repite fallback en una URL fallida nueva', () => {
    expect(servicio.imagenUrl('')).toBe(`/${IMAGEN_JUEGO_PREDETERMINADA}`);

    const imagen = document.createElement('img');
    imagen.setAttribute('src', 'https://cdn.example.com/fallida.webp');
    const errorImagen = new Event('error');
    Object.defineProperty(errorImagen, 'target', { value: imagen });
    servicio.manejarErrorImagen(errorImagen);
    expect(imagen.getAttribute('src')).toBe(`/${IMAGEN_JUEGO_PREDETERMINADA}`);

    imagen.setAttribute('src', 'https://cdn.example.com/otra-fallida.webp');
    servicio.manejarErrorImagen(errorImagen);
    expect(imagen.getAttribute('src')).toBe(`/${IMAGEN_JUEGO_PREDETERMINADA}`);
  });
});
