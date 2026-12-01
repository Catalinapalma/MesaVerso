import { Injectable, inject } from '@angular/core';
import { CUENTAS_DEMO } from '../data/datos-iniciales';
import { SesionDemo } from '../models/usuario';
import { PersonasService } from './personas.service';
import { StorageService } from './storage.service';

/** Cuenta creada desde el registro. La clave NUNCA se guarda: solo un hash con sal. */
export interface CuentaRegistrada {
  correo: string;
  nombre: string;
  salt: string;
  hash: string;
}

/** S6 · Cuentas registradas y verificación de la clave.
 * Usa SHA-256 con sal (Web Crypto). Es una simulación local: en un sistema real
 * la verificación se hace en el servidor con un algoritmo como bcrypt o Argon2. */
@Injectable({ providedIn: 'root' })
export class CuentasService {
  private readonly storage = inject(StorageService);
  private readonly personas = inject(PersonasService);

  /** Cuentas creadas en el registro (sin clave en texto plano). */
  registradas(): CuentaRegistrada[] { return this.storage.leer<CuentaRegistrada[]>('cuentas', []); }

  /** Indica si un correo ya pertenece a una cuenta demo, a una cuenta registrada o a una ficha de cliente.
   * @param correo Correo escrito en el formulario de registro.
   * @returns true si el correo ya está en uso; false si está libre. */
  correoOcupado(correo: string): boolean {
    const buscado = correo.trim().toLowerCase();
    return CUENTAS_DEMO.some(c => c.correo === buscado)
      || this.registradas().some(c => c.correo === buscado)
      || this.personas.clientes().some(c => c.correo.toLowerCase() === buscado)
      || this.personas.usuarios().some(u => u.correo.toLowerCase() === buscado);
  }

  /** Guarda una cuenta nueva. Genera una sal aleatoria y guarda solo el hash de la clave.
   * @param correo Correo de la cuenta (se guarda en minúsculas).
   * @param nombre Nombre que se muestra en el menú.
   * @param clave Clave escrita por la persona; no se guarda tal cual.
   * @returns Promesa que se resuelve cuando la cuenta quedó guardada. */
  async registrar(correo: string, nombre: string, clave: string): Promise<void> {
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
   * @param correo Correo escrito en el login.
   * @param clave Clave escrita en el login.
   * @returns Promesa con la sesión si coinciden; null si no. */
  async verificar(correo: string, clave: string): Promise<SesionDemo | null> {
    const buscado = correo.trim().toLowerCase();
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
