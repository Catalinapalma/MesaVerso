import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CatalogoService } from './catalogo.service';
import { PedidosService } from './pedidos.service';
import { SesionService } from './sesion.service';
import { StorageService } from './storage.service';
import { Juego } from '../models/juego';
import { ItemCarrito, Pedido } from '../models/pedido';

/**
 * Gestiona el carrito de la tienda.
 * Cada cliente autenticado usa una entrada de `mv_s4_carritos` indexada por su
 * correo normalizado; invitados y administradores no tienen acceso al carrito.
 * Las operaciones conservan las validaciones de stock y el flujo de compra.
 */
@Injectable({ providedIn: 'root' })
export class CarritoService {
  private readonly storage = inject(StorageService);
  private readonly catalogo = inject(CatalogoService);
  private readonly pedidos = inject(PedidosService);
  private readonly sesion = inject(SesionService);

  /** Devuelve el carrito del cliente activo.
   * @returns Líneas del carrito; una lista vacía para invitado o administrador. */
  items(): ItemCarrito[] {
    const correo = this.correoCliente();
    if (!correo) return [];
    const carritos = this.storage.leer<Record<string, ItemCarrito[]>>('carritos', {});
    return Array.isArray(carritos[correo]) ? carritos[correo] : [];
  }

  /** Unidades totales del cliente activo para el contador del menú. */
  get cantidad(): number { return this.items().reduce((suma, i) => suma + i.cantidad, 0); }

  /** Líneas listas para mostrar con juego, cantidad y subtotal.
   * @returns Líneas resueltas desde el catálogo compartido. */
  lineas(): { id: number; juego: Juego | null; cantidad: number; subtotal: number }[] {
    return this.items()
      .map(item => {
        const juego = this.catalogo.porId(item.id) ?? null;
        return {
          id: item.id,
          juego,
          cantidad: item.cantidad,
          subtotal: juego ? this.catalogo.precioFinal(juego) * item.cantidad : 0
        };
      });
  }

  total(): number { return this.lineas().reduce((suma, linea) => suma + linea.subtotal, 0); }

  /** Agrega una unidad al carrito del cliente activo respetando el stock.
   * @param id Identificador del juego.
   * @returns true si se agregó; false si no hay cliente activo o no hay stock. */
  agregar(id: number): boolean {
    if (!this.correoCliente()) return false;
    const juego = this.catalogo.porId(id);
    if (!juego || juego.stock <= 0) return false;
    const lista = this.items();
    const existente = lista.find(i => i.id === id);
    if (existente) {
      if (existente.cantidad >= juego.stock) return false;
      existente.cantidad += 1;
    } else {
      lista.push({ id, cantidad: 1 });
    }
    this.guardarItems(lista);
    return true;
  }

  /** Cambia la cantidad del cliente activo (+1 o -1).
   * Si llega a cero, el juego sale del carrito.
   * @param id Identificador del juego.
   * @param delta Cambio de cantidad.
   * @returns Nada; no modifica datos si no hay cliente activo. */
  cambiar(id: number, delta: number): void {
    if (!this.correoCliente()) return;
    const juego = this.catalogo.porId(id);
    if (delta > 0 && !juego) return;
    const lista = this.items()
      .map(i => i.id === id
        ? { ...i, cantidad: juego ? Math.min(i.cantidad + delta, juego.stock) : i.cantidad + delta }
        : i)
      .filter(i => i.cantidad > 0);
    this.guardarItems(lista);
  }

  /** Quita una línea del carrito del cliente activo.
   * @param id Identificador del juego.
   * @returns Nada; no modifica datos si no hay cliente activo. */
  quitar(id: number): void {
    if (!this.correoCliente()) return;
    this.guardarItems(this.items().filter(i => i.id !== id));
  }

  /** Vacía solo el carrito del cliente activo.
   * @returns Nada; no modifica datos si no hay cliente activo. */
  vaciar(): void {
    if (!this.correoCliente()) return;
    this.guardarItems([]);
  }

  /** Revisa si alguna línea pide más unidades de las que quedan en stock.
   * @returns Nombre del primer juego sin stock suficiente, o null si todo está disponible. */
  productoSinStock(): string | null {
    const malo = this.lineas().find(linea => !linea.juego || linea.cantidad > linea.juego.stock);
    return malo ? (malo.juego?.nombre ?? `producto eliminado (ID ${malo.id})`) : null;
  }

  /**
   * Actualiza stock por HTTP y solo después crea el pedido local y vacía el carrito.
   * Vuelve a consultar el catálogo para validar disponibilidad y actualiza el stock
   * de cada línea por HTTP.
   * Si falla una actualización, intenta revertir las ya confirmadas y recarga el
   * catálogo. JSON Server no ofrece transacciones, por lo que la compensación es
   * una recuperación de mejor esfuerzo y puede fallar también.
   * @param correo Correo del cliente que compra.
   * @param despacho Dirección de despacho escrita por el cliente.
   * @param pago Medio de pago simulado.
   * @returns El pedido local, una vez confirmados todos los cambios de stock.
   * @throws Error si el carrito es inválido, falta stock, falla una actualización o
   * no se puede recuperar el catálogo.
   */
  async confirmar(correo: string, despacho: string, pago: string): Promise<Pedido> {
    if (!this.sesion.esCliente) throw new Error('Debes iniciar sesión como cliente para confirmar la compra.');
    if (!this.items().length) throw new Error('El carrito está vacío.');

    await firstValueFrom(this.catalogo.cargar());
    const lineas = this.lineas();
    const eliminada = lineas.find(linea => !linea.juego);
    if (eliminada) throw new Error(`El producto eliminado (ID ${eliminada.id}) sigue en el carrito. Quítalo antes de pagar.`);
    const sinStock = lineas.find(linea => linea.juego && linea.cantidad > linea.juego.stock);
    if (sinStock?.juego) throw new Error(`No hay stock suficiente de ${sinStock.juego.nombre}. Ajusta la cantidad.`);

    const lineasValidas = lineas.filter(
      (linea): linea is { id: number; juego: Juego; cantidad: number; subtotal: number } => linea.juego !== null
    );
    const anteriores: Juego[] = [];
    try {
      for (const linea of lineasValidas) {
        anteriores.push(linea.juego);
        await firstValueFrom(this.catalogo.ajustarStock(linea.juego.id, -linea.cantidad));
      }
    } catch (error) {
      const fallosRecuperacion: string[] = [];
      for (const juego of anteriores.reverse()) {
        try {
          await firstValueFrom(this.catalogo.actualizar(juego));
        } catch (errorReversion) {
          fallosRecuperacion.push(errorReversion instanceof Error ? errorReversion.message : 'Falló una reversión de stock.');
        }
      }
      try {
        await firstValueFrom(this.catalogo.cargar());
      } catch (errorRecarga) {
        fallosRecuperacion.push(errorRecarga instanceof Error ? errorRecarga.message : 'Falló la recarga del catálogo.');
      }
      const detalle = error instanceof Error ? error.message : 'Error HTTP desconocido.';
      const recuperacion = fallosRecuperacion.length
        ? ` No se pudieron revertir todos los cambios: ${fallosRecuperacion.join(' ')}`
        : ' Se intentaron revertir los cambios parciales y el catálogo se recargó.';
      throw new Error(`No se confirmó el pedido. ${detalle}${recuperacion}`);
    }

    const pedido = this.pedidos.agregar({
      correo,
      cliente: correo,
      items: lineasValidas.map(linea => ({
        id: linea.juego.id,
        nombre: linea.juego.nombre,
        cantidad: linea.cantidad,
        precio: this.catalogo.precioFinal(linea.juego)
      })),
      total: lineasValidas.reduce((suma, linea) => suma + linea.subtotal, 0),
      fecha: new Date().toISOString().slice(0, 10),
      estado: 'Pagado (simulado)',
      despacho,
      pago
    });
    this.vaciar();
    return pedido;
  }

  /** Obtiene el correo normalizado del cliente activo.
   * @returns Correo normalizado, o null si no hay cliente autenticado. */
  private correoCliente(): string | null {
    if (!this.sesion.esCliente) return null;
    const correo = this.sesion.correo.trim().toLowerCase();
    return correo || null;
  }

  /** Guarda la lista únicamente en la entrada del cliente activo.
   * @param items Líneas que reemplazarán el carrito del cliente activo.
   * @returns Nada; no escribe si no hay cliente autenticado. */
  private guardarItems(items: ItemCarrito[]): void {
    const correo = this.correoCliente();
    if (!correo) return;
    const carritos = this.storage.leer<Record<string, ItemCarrito[]>>('carritos', {});
    carritos[correo] = items;
    this.storage.guardar('carritos', carritos);
  }
}
