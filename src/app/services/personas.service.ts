import { Injectable, inject } from '@angular/core';
import { CLIENTES_INICIALES, USUARIOS_INICIALES } from '../data/datos-iniciales';
import { Cliente, Usuario } from '../models/usuario';
import { StorageService } from './storage.service';

/**
 * Clientes, usuarios y perfiles.
 * Usa el correo normalizado como identificador común y mantiene sincronizadas
 * las fichas de cliente y usuario.
 */
@Injectable({ providedIn: 'root' })
export class PersonasService {
  private readonly storage = inject(StorageService);

  clientes(): Cliente[] { return this.storage.leer<Cliente[]>('clientes', CLIENTES_INICIALES); }
  usuarios(): Usuario[] { return this.storage.leer<Usuario[]>('usuarios', USUARIOS_INICIALES); }

  /** Datos del perfil de un correo: primero busca en clientes, luego en usuarios.
   * @param correo Correo normalizado de la cuenta.
   * @returns Nombre, teléfono y dirección disponibles. */
  perfil(correo: string): { nombre: string; telefono: string; direccion: string } {
    const buscado = correo.trim().toLowerCase();
    const cliente = this.clientes().find(c => c.correo.toLowerCase() === buscado);
    if (cliente) return { nombre: cliente.nombre, telefono: cliente.telefono, direccion: cliente.direccion };
    const usuario = this.usuarios().find(u => u.correo.toLowerCase() === buscado);
    return { nombre: usuario?.nombre ?? '', telefono: '', direccion: '' };
  }

  /** Actualiza el perfil y la ficha de usuario asociada.
   * findIndex() busca la ficha; si no existe, la crea.
   * @param correo Correo que identifica al cliente.
   * @param datos Nombre, teléfono y dirección nuevos.
   * @returns Nada; guarda los cambios en localStorage. */
  guardarPerfil(correo: string, datos: { nombre: string; telefono: string; direccion: string }): void {
    const buscado = correo.trim().toLowerCase();
    const nombre = datos.nombre.trim();
    const lista = this.clientes();
    const posicion = lista.findIndex(c => c.correo.toLowerCase() === buscado);
    if (posicion >= 0) {
      lista[posicion] = { ...lista[posicion], ...datos, nombre };
    } else {
      lista.push({ id: Math.max(0, ...lista.map(c => c.id)) + 1, correo: buscado, ...datos, nombre });
    }
    this.storage.guardar('clientes', lista);

    const usuarios = this.usuarios();
    const usuarioPosicion = usuarios.findIndex(u => u.correo.toLowerCase() === buscado);
    if (usuarioPosicion >= 0) {
      usuarios[usuarioPosicion] = { ...usuarios[usuarioPosicion], nombre };
    } else {
      usuarios.push({
        id: Math.max(0, ...usuarios.map(u => u.id)) + 1,
        nombre,
        usuario: buscado.split('@')[0],
        correo: buscado,
        rol: 'cliente'
      });
    }
    this.storage.guardar('usuarios', usuarios);
  }

  /** Crea un cliente nuevo con fichas normalizadas de cliente y usuario.
   * @param datos Datos personales del cliente, incluido el correo.
   * @returns Nada; guarda ambas fichas en LocalStorage. */
  agregarCliente(datos: Omit<Cliente, 'id'>): void {
    const correo = datos.correo.trim().toLowerCase();
    const nombre = datos.nombre.trim();
    const lista = this.clientes();
    this.storage.guardar('clientes', [...lista, {
      ...datos,
      correo,
      nombre,
      id: Math.max(0, ...lista.map(c => c.id)) + 1
    }]);
    const usuarios = this.usuarios();
    this.storage.guardar('usuarios', [...usuarios, {
      id: Math.max(0, ...usuarios.map(u => u.id)) + 1,
      nombre, usuario: correo.split('@')[0], correo, rol: 'cliente'
    }]);
  }

  /** Elimina las fichas de cliente y usuario asociadas a un correo.
   * @param correo Correo normalizado.
   * @returns Nada; conserva las cuentas administrativas. */
  eliminarPorCorreo(correo: string): void {
    const buscado = correo.trim().toLowerCase();
    this.storage.guardar('clientes', this.clientes().filter(c => c.correo.toLowerCase() !== buscado));
    this.storage.guardar('usuarios', this.usuarios().filter(u =>
      u.correo.toLowerCase() !== buscado || u.rol === 'administrador'
    ));
  }

  /** Elimina solo la ficha de cliente por ID.
   * @param id Identificador de la ficha.
   * @returns Nada. */
  eliminarCliente(id: number): void {
    this.storage.guardar('clientes', this.clientes().filter(c => c.id !== id));
  }

  /** Elimina una ficha de usuario por ID, protegiendo administradores.
   * @param id Identificador de la ficha.
   * @returns Nada. */
  eliminarUsuario(id: number): void {
    // Protección de demo: el administrador no puede eliminarse a sí mismo.
    this.storage.guardar('usuarios', this.usuarios().filter(u => u.rol === 'administrador' || u.id !== id));
  }
}
