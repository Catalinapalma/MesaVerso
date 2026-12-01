import { Injectable, inject } from '@angular/core';
import { CuentasService } from './cuentas.service';
import { SesionDemo } from '../models/usuario';

/** S4 · Sesión de PRUEBA guardada en sessionStorage (igual que S3).
 * Es simulada: el navegador es manipulable, no es seguridad real. */
@Injectable({ providedIn: 'root' })
export class SesionService {
  private readonly prefijo = 'mv_s4_';
  private readonly cuentas = inject(CuentasService);

  get rol(): string { return sessionStorage.getItem(this.prefijo + 'rol') || ''; }
  get correo(): string { return sessionStorage.getItem(this.prefijo + 'correo') || ''; }
  get nombre(): string { return sessionStorage.getItem(this.prefijo + 'nombre') || ''; }
  get activa(): boolean { return Boolean(this.rol); }
  get esCliente(): boolean { return this.rol === 'cliente'; }
  get esAdmin(): boolean { return this.rol === 'administrador'; }

  /** Verifica la cuenta (demo o registrada); si coincide, inicia la sesión.
   * @param correo Correo escrito en el login.
   * @param clave Clave escrita en el login.
   * @returns Promesa con true si la sesión quedó iniciada; false en otro caso. */
  async entrar(correo: string, clave: string): Promise<boolean> {
    const sesionNueva = await this.cuentas.verificar(correo, clave);
    if (!sesionNueva) return false;
    this.iniciar(sesionNueva);
    return true;
  }

  iniciar(usuario: SesionDemo): void {
    sessionStorage.setItem(this.prefijo + 'rol', usuario.rol);
    sessionStorage.setItem(this.prefijo + 'correo', usuario.correo);
    sessionStorage.setItem(this.prefijo + 'nombre', usuario.nombre);
  }

  /** Cambia el nombre que se muestra en el menú (se usa al editar el perfil). */
  cambiarNombre(nombre: string): void { sessionStorage.setItem(this.prefijo + 'nombre', nombre); }

  salir(): void { ['rol', 'correo', 'nombre'].forEach(k => sessionStorage.removeItem(this.prefijo + k)); }
}
