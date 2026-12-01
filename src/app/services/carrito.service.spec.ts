import { TestBed } from '@angular/core/testing';
import { CarritoService } from './carrito.service';

/** Juego de prueba con el stock indicado. */
function juegoDePrueba(stock: number) {
  return { id: 1, nombre: 'Juego de prueba', categoria: 'Estrategia', precio: 1000,
    precioOferta: null, stock, imagen: 'img/catan.png', descripcion: 'Solo para pruebas' };
}

describe('CarritoService · control de stock (S6)', () => {
  let servicio: CarritoService;

  beforeEach(() => {
    localStorage.removeItem('mv_s4_productos');
    localStorage.removeItem('mv_s4_carrito');
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(CarritoService);
  });

  afterEach(() => {
    localStorage.removeItem('mv_s4_productos');
    localStorage.removeItem('mv_s4_carrito');
  });

  it('agregar() no deja sumar un juego que no tiene stock', () => {
    // Arrange: el juego existe, pero está agotado.
    localStorage.setItem('mv_s4_productos', JSON.stringify([juegoDePrueba(0)]));
    // Act
    const agregado = servicio.agregar(1);
    // Assert
    expect(agregado).toBeFalse();
  });

  it('productoSinStock() avisa cuando el admin bajó el stock después de agregar al carrito', () => {
    // Arrange: el cliente agregó 2 unidades cuando había 2 en stock.
    localStorage.setItem('mv_s4_productos', JSON.stringify([juegoDePrueba(2)]));
    localStorage.setItem('mv_s4_carrito', JSON.stringify([{ id: 1, cantidad: 2 }]));
    // Act: el admin deja solo 1 unidad.
    localStorage.setItem('mv_s4_productos', JSON.stringify([juegoDePrueba(1)]));
    // Assert
    expect(servicio.productoSinStock()).toBe('Juego de prueba');
  });
});
