import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CarritoService } from './carrito.service';
import { CatalogoService } from './catalogo.service';
import { SesionService } from './sesion.service';
import { StorageService } from './storage.service';
import { Juego } from '../models/juego';
import { ItemCarrito } from '../models/pedido';

const JUEGO: Juego = {
  id: 1, nombre: 'Juego de prueba', categoria: 'Estrategia', precio: 1000,
  precioOferta: null, stock: 2, imagen: 'img/catan.png', descripcion: 'Solo para pruebas'
};
const OTRO_JUEGO: Juego = {
  ...JUEGO, id: 2, nombre: 'Otro juego'
};
const CLIENTE_A = 'cliente-a@correo.cl';
const CLIENTE_B = 'cliente-b@correo.cl';

describe('CarritoService · catálogo REST, stock y carrito por cuenta', () => {
  let servicio: CarritoService;
  let catalogo: CatalogoService;
  let sesion: SesionService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('mv_s4_carrito');
    localStorage.removeItem('mv_s4_carritos');
    localStorage.removeItem('mv_s4_pedidos');
    localStorage.removeItem('mv_s4_ultimoPedido');
    sessionStorage.removeItem('mv_s4_rol');
    sessionStorage.removeItem('mv_s4_correo');
    sessionStorage.removeItem('mv_s4_nombre');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    servicio = TestBed.inject(CarritoService);
    catalogo = TestBed.inject(CatalogoService);
    sesion = TestBed.inject(SesionService);
    http = TestBed.inject(HttpTestingController);
    iniciarCliente(CLIENTE_A);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('mv_s4_carrito');
    localStorage.removeItem('mv_s4_carritos');
    localStorage.removeItem('mv_s4_pedidos');
    localStorage.removeItem('mv_s4_ultimoPedido');
    sessionStorage.removeItem('mv_s4_rol');
    sessionStorage.removeItem('mv_s4_correo');
    sessionStorage.removeItem('mv_s4_nombre');
  });

  function iniciarCliente(correo: string): void {
    sesion.iniciar({ rol: 'cliente', correo, nombre: correo });
  }

  function guardarCarrito(correo: string, items: ItemCarrito[]): void {
    const carritos = JSON.parse(localStorage.getItem('mv_s4_carritos') ?? '{}') as Record<string, ItemCarrito[]>;
    carritos[correo] = items;
    localStorage.setItem('mv_s4_carritos', JSON.stringify(carritos));
  }

  function leerCarrito(correo: string): ItemCarrito[] {
    const carritos = JSON.parse(localStorage.getItem('mv_s4_carritos') ?? '{}') as Record<string, ItemCarrito[]>;
    return carritos[correo] ?? [];
  }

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
    guardarCarrito(CLIENTE_A, [{ id: 1, cantidad: 1 }]);
    const compra = servicio.confirmar(CLIENTE_A, '', 'Débito');
    http.expectOne('/api/juegos').flush([]);
    await expectAsync(compra).toBeRejectedWithError(/producto eliminado/);
    expect(servicio.items()).toEqual([{ id: 1, cantidad: 1 }]);
    http.expectNone('/api/juegos/1');
  });

  it('crea el pedido y vacía el carrito solo después del PUT confirmado', async () => {
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    expect(servicio.agregar(1)).toBeTrue();
    const compra = servicio.confirmar(CLIENTE_A, 'Dirección', 'Débito');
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
    guardarCarrito(CLIENTE_A, [{ id: 1, cantidad: 1 }, { id: 2, cantidad: 1 }]);
    const compra = servicio.confirmar(CLIENTE_A, '', 'Débito');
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

  it('el cliente A agrega productos únicamente a su carrito', () => {
    sesion.iniciar({ rol: 'cliente', correo: CLIENTE_A.toUpperCase(), nombre: 'Cliente A' });
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);

    expect(servicio.agregar(1)).toBeTrue();
    expect(leerCarrito(CLIENTE_A)).toEqual([{ id: 1, cantidad: 1 }]);
    expect(leerCarrito(CLIENTE_B)).toEqual([]);
  });

  it('el cliente B no visualiza los productos del cliente A', () => {
    guardarCarrito(CLIENTE_A, [{ id: 1, cantidad: 2 }]);
    iniciarCliente(CLIENTE_B);

    expect(servicio.items()).toEqual([]);
    expect(servicio.cantidad).toBe(0);
  });

  it('el cliente A recupera su carrito al volver a iniciar sesión', () => {
    guardarCarrito(CLIENTE_A, [{ id: 1, cantidad: 2 }]);
    iniciarCliente(CLIENTE_B);
    expect(servicio.items()).toEqual([]);

    iniciarCliente(CLIENTE_A);
    expect(servicio.items()).toEqual([{ id: 1, cantidad: 2 }]);
    expect(servicio.cantidad).toBe(2);
  });

  it('cerrar sesión conserva el carrito, oculta los productos y reinicia el contador', () => {
    guardarCarrito(CLIENTE_A, [{ id: 1, cantidad: 2 }]);
    expect(servicio.cantidad).toBe(2);

    sesion.salir();
    expect(servicio.items()).toEqual([]);
    expect(servicio.cantidad).toBe(0);

    iniciarCliente(CLIENTE_A);
    expect(servicio.items()).toEqual([{ id: 1, cantidad: 2 }]);
  });

  it('un usuario no autenticado o administrador no puede agregar productos', () => {
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);

    sesion.salir();
    expect(servicio.agregar(1)).toBeFalse();
    sesion.iniciar({ rol: 'administrador', correo: 'admin@mesaverso.cl', nombre: 'Admin' });
    expect(servicio.agregar(1)).toBeFalse();
    expect(localStorage.getItem('mv_s4_carritos')).toBeNull();
  });

  it('quitar o vaciar un carrito no afecta a otras cuentas', () => {
    guardarCarrito(CLIENTE_A, [{ id: 1, cantidad: 1 }, { id: 2, cantidad: 1 }]);
    guardarCarrito(CLIENTE_B, [{ id: 2, cantidad: 3 }]);

    servicio.quitar(1);
    expect(leerCarrito(CLIENTE_A)).toEqual([{ id: 2, cantidad: 1 }]);
    expect(leerCarrito(CLIENTE_B)).toEqual([{ id: 2, cantidad: 3 }]);

    iniciarCliente(CLIENTE_B);
    servicio.vaciar();
    expect(leerCarrito(CLIENTE_B)).toEqual([]);
    expect(leerCarrito(CLIENTE_A)).toEqual([{ id: 2, cantidad: 1 }]);
  });

  it('no asigna el carrito global antiguo a una cuenta', () => {
    localStorage.setItem('mv_s4_carrito', JSON.stringify([{ id: 1, cantidad: 1 }]));

    expect(servicio.items()).toEqual([]);
    expect(servicio.cantidad).toBe(0);
  });

  it('el restablecimiento limpia todos los carritos y la clave global antigua', () => {
    const storage = TestBed.inject(StorageService);
    guardarCarrito(CLIENTE_A, [{ id: 1, cantidad: 1 }]);
    guardarCarrito(CLIENTE_B, [{ id: 2, cantidad: 1 }]);
    localStorage.setItem('mv_s4_carrito', JSON.stringify([{ id: 1, cantidad: 1 }]));

    storage.restablecer();

    expect(localStorage.getItem('mv_s4_carritos')).toBeNull();
    expect(localStorage.getItem('mv_s4_carrito')).toBeNull();
  });
});
