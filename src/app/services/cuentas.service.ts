import { Injectable, inject } from '@angular/core';
import { CUENTAS_DEMO } from '../data/datos-iniciales';
import { Cliente, SesionDemo } from '../models/usuario';
import { PersonasService } from './personas.service';
import { StorageService } from './storage.service';

/** Cuenta creada desde el registro. La clave NUNCA se guarda: solo un hash con sal. */
export interface CuentaRegistrada {
  correo: string;
  nombre: string;
  salt: string;
  hash: string;
}

/**
 * Cuentas registradas y verificación de clave.
 * Usa SHA-256 con sal (Web Crypto), mantiene la coherencia con clientes y usuarios,
 * y registra correos eliminados para evitar reutilización de historiales.
 * Es una simulación local; en un sistema real la verificación se realiza en servidor.
 */
@Injectable({ providedIn: 'root' })
export class CuentasService {
  private readonly storage = inject(StorageService);
  private readonly personas = inject(PersonasService);

  /** Cuentas creadas en el registro (sin clave en texto plano). */
  registradas(): CuentaRegistrada[] { return this.storage.leer<CuentaRegistrada[]>('cuentas', []); }

  /** Correos eliminados para impedir su reutilización.
   * @returns Lista de correos normalizados. */
  eliminados(): string[] { return this.storage.leer<string[]>('correosEliminados', []); }

  /** Indica si un correo pertenece a una cuenta demo, registrada, ficha o
   * registro de eliminados.
   * @param correo Correo escrito en el formulario de registro.
   * @returns true si el correo ya está en uso; false si está libre. */
  correoOcupado(correo: string): boolean {
    const buscado = correo.trim().toLowerCase();
    return CUENTAS_DEMO.some(c => c.correo === buscado)
      || this.eliminados().includes(buscado)
      || this.registradas().some(c => c.correo === buscado)
      || this.personas.clientes().some(c => c.correo.toLowerCase() === buscado)
      || this.personas.usuarios().some(u => u.correo.toLowerCase() === buscado);
  }

  /** Guarda una cuenta nueva. Genera una sal aleatoria y guarda solo el hash de la clave.
   * Este método conserva el registro de cuenta aislado; el registro desde UI usa
   * `registrarCliente()` para crear las tres fichas coherentes.
   * @param correo Correo de la cuenta (se guarda en minúsculas).
   * @param nombre Nombre que se muestra en el menú.
   * @param clave Clave escrita por la persona; no se guarda tal cual.
   * @returns Promesa que se resuelve cuando la cuenta quedó guardada. */
  async registrar(correo: string, nombre: string, clave: string): Promise<void> {
    if (this.correoOcupado(correo)) throw new Error('Ese correo ya está registrado o fue eliminado.');
    await this.guardarCuenta(correo, nombre, clave);
  }

  /** Registra una cuenta y crea su ficha coherente de cliente y usuario.
   * Normaliza el correo y evita registros duplicados o correos eliminados.
   * @param datos Datos personales del cliente.
   * @param clave Clave escrita por la persona.
   * @returns Promesa que se resuelve cuando las tres fichas quedaron guardadas.
   * @throws Error si el correo está ocupado o fue eliminado. */
  async registrarCliente(datos: Omit<Cliente, 'id'>, clave: string): Promise<void> {
    const correo = datos.correo.trim().toLowerCase();
    if (this.correoOcupado(correo)) throw new Error('Ese correo ya está registrado o fue eliminado.');
    const salt = generarSal();
    const hash = await hashConSal(clave, salt);
    this.personas.agregarCliente({ ...datos, correo, nombre: datos.nombre.trim() });
    this.storage.guardar('cuentas', [...this.registradas(), {
      correo,
      nombre: datos.nombre.trim(),
      salt,
      hash
    }]);
  }

  /** Actualiza el nombre de una cuenta registrada.
   * @param correo Correo normalizado de la cuenta.
   * @param nombre Nombre nuevo.
   * @returns true si la cuenta existe y se actualizó; false si no existe. */
  actualizarNombre(correo: string, nombre: string): boolean {
    const buscado = correo.trim().toLowerCase();
    const lista = this.registradas();
    const posicion = lista.findIndex(c => c.correo === buscado);
    if (posicion < 0) return false;
    lista[posicion] = { ...lista[posicion], nombre: nombre.trim() };
    this.storage.guardar('cuentas', lista);
    return true;
  }

  /** Elimina una cuenta registrada o demo y sus datos asociados, conservando pedidos.
   * El correo queda bloqueado para impedir que una nueva cuenta acceda al historial.
   * Las cuentas administrativas predefinidas no pueden eliminarse.
   * @param correo Correo normalizado de la cuenta.
   * @returns true si se eliminó; false si estaba protegida o no existía. */
  eliminarCuenta(correo: string): boolean {
    const buscado = correo.trim().toLowerCase();
    const cuentaDemo = CUENTAS_DEMO.find(c => c.correo === buscado);
    if (cuentaDemo?.rol === 'administrador') return false;
    const usuario = this.personas.usuarios().find(u => u.correo.toLowerCase() === buscado);
    if (usuario?.rol === 'administrador') return false;

    const existe = Boolean(cuentaDemo)
      || this.registradas().some(c => c.correo === buscado)
      || this.personas.clientes().some(c => c.correo.toLowerCase() === buscado)
      || Boolean(usuario);
    if (!existe) return false;

    const eliminados = this.eliminados();
    if (!eliminados.includes(buscado)) this.storage.guardar('correosEliminados', [...eliminados, buscado]);
    this.storage.guardar('cuentas', this.registradas().filter(c => c.correo !== buscado));
    this.personas.eliminarPorCorreo(buscado);
    const carritos = this.storage.leer<Record<string, unknown>>('carritos', {});
    delete carritos[buscado];
    this.storage.guardar('carritos', carritos);
    return true;
  }

  /** Guarda una cuenta registrada con hash y sal.
   * @param correo Correo de la cuenta.
   * @param nombre Nombre de la cuenta.
   * @param clave Clave en texto.
   * @returns Promesa que termina al guardar la cuenta. */
  private async guardarCuenta(correo: string, nombre: string, clave: string): Promise<void> {
    const salt = generarSal();
    const hash = await hashConSal(clave, salt);
    const cuenta: CuentaRegistrada = { correo: correo.trim().toLowerCase(), nombre: nombre.trim(), salt, hash };
    this.storage.guardar('cuentas', [...this.registradas(), cuenta]);
  }

  /** Indica si el correo tiene una cuenta creada en el registro (no una cuenta demo).
   * @param correo Correo de la sesión actual.
   * @returns true si la cuenta fue registrada; false si no. */
  esRegistrada(correo: string): boolean {
    const buscado = correo.trim().toLowerCase();
    return this.registradas().some(c => c.correo === buscado);
  }

  /** Cambia la clave de una cuenta registrada si la clave actual es correcta.
   * Genera una sal nueva y guarda el hash de la clave nueva.
   * @param correo Correo de la cuenta registrada.
   * @param actual Clave actual escrita por la persona.
   * @param nueva Clave nueva (no se guarda tal cual).
   * @returns Promesa con true si se cambió; false si la clave actual no coincide o la cuenta no existe. */
  async cambiarClave(correo: string, actual: string, nueva: string): Promise<boolean> {
    const buscado = correo.trim().toLowerCase();
    const lista = this.registradas();
    const posicion = lista.findIndex(c => c.correo === buscado);
    if (posicion < 0) return false;
    const actualHash = await hashConSal(actual, lista[posicion].salt);
    if (actualHash !== lista[posicion].hash) return false;
    const salt = generarSal();
    lista[posicion] = { ...lista[posicion], salt, hash: await hashConSal(nueva, salt) };
    this.storage.guardar('cuentas', lista);
    return true;
  }

  /** Revisa correo y clave: primero las cuentas demo, luego las registradas.
   * Los correos eliminados siempre fallan antes de comprobar credenciales.
   * @param correo Correo escrito en el login.
   * @param clave Clave escrita en el login.
   * @returns Promesa con la sesión si coinciden; null si no. */
  async verificar(correo: string, clave: string): Promise<SesionDemo | null> {
    const buscado = correo.trim().toLowerCase();
    if (this.eliminados().includes(buscado)) return null;
    const demo = CUENTAS_DEMO.find(c => c.correo === buscado && c.clave === clave);
    if (demo) return { rol: demo.rol, correo: demo.correo, nombre: demo.nombre };

    const cuenta = this.registradas().find(c => c.correo === buscado);
    if (!cuenta) return null;
    const hash = await hashConSal(clave, cuenta.salt);
    return hash === cuenta.hash ? { rol: 'cliente', correo: cuenta.correo, nombre: cuenta.nombre } : null;
  }
}

/** Calcula SHA-256 de (sal + clave) y lo devuelve en hexadecimal.
 * @param clave Clave en texto.
 * @param salt Sal aleatoria guardada junto a la cuenta.
 * @returns Hash en hexadecimal. */
async function hashConSal(clave: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(salt + clave);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

/** Genera una sal aleatoria de 16 bytes en hexadecimal.
 * @returns Texto de 32 caracteres hexadecimales. */
function generarSal(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}
