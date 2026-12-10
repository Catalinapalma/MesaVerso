import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CarritoService } from './carrito.service';
import { CatalogoService } from './catalogo.service';
import { Juego } from '../models/juego';

const JUEGO: Juego = {
  id: 1, nombre: 'Juego de prueba', categoria: 'Estrategia', precio: 1000,
  precioOferta: null, stock: 2, imagen: 'img/catan.png', descripcion: 'Solo para pruebas'
};
const OTRO_JUEGO: Juego = {
  ...JUEGO, id: 2, nombre: 'Otro juego'
};

describe('CarritoService · catálogo REST y stock', () => {
  let servicio: CarritoService;
  let catalogo: CatalogoService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('mv_s4_carrito');
    localStorage.removeItem('mv_s4_pedidos');
    localStorage.removeItem('mv_s4_ultimoPedido');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    servicio = TestBed.inject(CarritoService);
    catalogo = TestBed.inject(CatalogoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('mv_s4_carrito');
    localStorage.removeItem('mv_s4_pedidos');
    localStorage.removeItem('mv_s4_ultimoPedido');
  });

  it('no permite agregar un producto agotado', () => {
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([{ ...JUEGO, stock: 0 }]);
    expect(servicio.agregar(1)).toBeFalse();
  });

  it('usa el stock actualizado por API para limitar las cantidades del carrito', () => {
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    expect(servicio.agregar(1)).toBeTrue();
    expect(servicio.agregar(1)).toBeTrue();
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([{ ...JUEGO, stock: 1 }]);
    expect(servicio.productoSinStock()).toBe('Juego de prueba');
  });

  it('conserva y marca en el carrito un producto eliminado para impedir la compra', () => {
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    expect(servicio.agregar(1)).toBeTrue();
    catalogo.eliminar(1).subscribe();
    http.expectOne('/api/juegos/1').flush(null);
    expect(servicio.lineas()[0].juego).toBeNull();
    expect(servicio.productoSinStock()).toContain('producto eliminado');
  });

  it('impide pagar un producto eliminado y conserva la línea para que el cliente la quite', async () => {
    localStorage.setItem('mv_s4_carrito', JSON.stringify([{ id: 1, cantidad: 1 }]));
    const compra = servicio.confirmar('cliente@mesaverso.cl', '', 'Débito');
    http.expectOne('/api/juegos').flush([]);
    await expectAsync(compra).toBeRejectedWithError(/producto eliminado/);
    expect(servicio.items()).toEqual([{ id: 1, cantidad: 1 }]);
    http.expectNone('/api/juegos/1');
  });

  it('crea el pedido y vacía el carrito solo después del PUT confirmado', async () => {
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    expect(servicio.agregar(1)).toBeTrue();
    const compra = servicio.confirmar('cliente@mesaverso.cl', 'Dirección', 'Débito');
    http.expectOne('/api/juegos').flush([JUEGO]);
    await Promise.resolve();
    expect(localStorage.getItem('mv_s4_ultimoPedido')).toBeNull();
    const req = http.expectOne('/api/juegos/1');
    expect(req.request.method).toBe('PUT');
    req.flush({ ...JUEGO, stock: 1 });
    const pedido = await compra;
    expect(pedido.items[0].nombre).toBe('Juego de prueba');
    expect(servicio.items()).toEqual([]);
    expect(localStorage.getItem('mv_s4_ultimoPedido')).not.toBeNull();
    expect(catalogo.porId(1)?.stock).toBe(1);
  });

  it('no crea el pedido si falla un PUT y trata de revertir y recargar los stocks', async () => {
    localStorage.setItem('mv_s4_carrito', JSON.stringify([{ id: 1, cantidad: 1 }, { id: 2, cantidad: 1 }]));
    const compra = servicio.confirmar('cliente@mesaverso.cl', '', 'Débito');
    http.expectOne('/api/juegos').flush([JUEGO, OTRO_JUEGO]);
    await Promise.resolve();

    http.expectOne('/api/juegos/1').flush({ ...JUEGO, stock: 1 });
    await Promise.resolve();
    http.expectOne('/api/juegos/2').flush('Fallo', { status: 500, statusText: 'Server Error' });
    await Promise.resolve();

    http.expectOne('/api/juegos/2').flush(OTRO_JUEGO);
    await Promise.resolve();
    http.expectOne('/api/juegos/1').flush(JUEGO);
    await Promise.resolve();
    http.expectOne('/api/juegos').flush([JUEGO, OTRO_JUEGO]);

    await expectAsync(compra).toBeRejectedWithError(/No se confirmó el pedido/);
    expect(servicio.items().length).toBe(2);
    expect(localStorage.getItem('mv_s4_ultimoPedido')).toBeNull();
    expect(catalogo.todos()).toEqual([JUEGO, OTRO_JUEGO]);
  });
});
