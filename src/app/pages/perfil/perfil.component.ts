import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CuentasService } from '../../services/cuentas.service';
import { PersonasService } from '../../services/personas.service';
import { SesionService } from '../../services/sesion.service';
import { clavesCoinciden, mensajeError } from '../../validadores';

/**
 * Perfil con formulario reactivo. El nombre es obligatorio;
 * teléfono y dirección de despacho son opcionales.
 * Los datos personales se sincronizan entre cliente, usuario, cuenta y sesión.
 * El cambio de clave solo está disponible para cuentas registradas.
 */
@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './perfil.component.html'
})
export class PerfilComponent implements OnInit {
  readonly sesion = inject(SesionService);
  private readonly fb = inject(FormBuilder);
  private readonly personas = inject(PersonasService);
  private readonly cuentas = inject(CuentasService);
  mensaje = '';
  mensajeClave = '';
  claveOk = false;
  /** Indica qué campos de clave están visibles (true = se ve el texto). */
  ver: Record<string, boolean> = {};

  readonly formulario = this.fb.nonNullable.group({
    nombre: ['', [Validators.required]],
    telefono: [''],
    direccion: ['']
  });

  /** Formulario del cambio de clave. Las reglas de la clave nueva son las mismas del registro. */
  readonly claves = this.fb.nonNullable.group({
    claveActual: ['', [Validators.required]],
    clave: ['', [
      Validators.required,
      Validators.minLength(6),
      Validators.maxLength(18),
      Validators.pattern(/^(?=.*[A-ZÁÉÍÓÚÜÑ])(?=.*[0-9]).+$/)
    ]],
    repeticion: ['', [Validators.required]]
  }, { validators: clavesCoinciden });

  /** Carga en el formulario los datos guardados del cliente al entrar a la página. */
  ngOnInit(): void {
    // patchValue carga los datos guardados en el formulario al entrar.
    this.formulario.patchValue(this.personas.perfil(this.sesion.correo));
  }

  /** true solo si la sesión pertenece a una cuenta creada en el registro. */
  get puedeCambiarClave(): boolean { return this.cuentas.esRegistrada(this.sesion.correo); }

  /** Devuelve el mensaje de error de un campo, o cadena vacía si no hay error que mostrar.
   * @param campo Nombre del control dentro del formulario.
   * @param etiqueta Texto que aparece en el mensaje.
   * @returns Mensaje de error o cadena vacía. */
  /** Muestra u oculta el texto de un campo de clave.
   * @param campo Nombre del control (claveActual, clave o repeticion).
   * @returns Nada; cambia el estado visible del campo. */
  alternarVer(campo: string): void { this.ver[campo] = !this.ver[campo]; }

  mensajeDe(campo: string, etiqueta: string): string {
    return mensajeError(this.formulario.get(campo), etiqueta);
  }

  mensajeDeClave(campo: string, etiqueta: string): string {
    return mensajeError(this.claves.get(campo), etiqueta);
  }

  /** Solo se muestra cuando la repetición ya fue escrita y no coincide. */
  get clavesDistintas(): boolean {
    return this.claves.hasError('clavesDistintas') && this.claves.controls.repeticion.touched;
  }

  /** Evento Guardar: valida el nombre y sincroniza los datos del perfil.
   * Actualiza cliente, usuario, cuenta registrada y sesión activa.
   * @returns Nada; actualiza el mensaje de la pantalla. */
  guardar(): void {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) { this.mensaje = ''; return; }
    const datos = this.formulario.getRawValue();
    this.personas.guardarPerfil(this.sesion.correo, datos);
    this.cuentas.actualizarNombre(this.sesion.correo, datos.nombre);
    this.sesion.cambiarNombre(datos.nombre);
    this.mensaje = 'Perfil actualizado (simulado).';
  }

  /** Evento Guardar clave: pide la clave actual y valida la nueva antes de cambiarla. */
  async cambiarClave(): Promise<void> {
    this.claves.markAllAsTouched();
    if (this.claves.invalid) {
      this.claveOk = false;
      this.mensajeClave = 'Revisa los datos de la clave nueva.';
      return;
    }
    const { claveActual, clave } = this.claves.getRawValue();
    const cambiada = await this.cuentas.cambiarClave(this.sesion.correo, claveActual, clave);
    this.claveOk = cambiada;
    this.mensajeClave = cambiada ? 'Clave actualizada. Úsala la próxima vez que inicies sesión.' : 'La clave actual no coincide.';
    if (cambiada) this.limpiarClave();
  }

  /** Evento Limpiar del perfil: vacía el formulario de datos personales.
   * @returns Nada. */
  limpiar(): void {
    this.formulario.reset();
    this.mensaje = '';
  }

  /** Evento Limpiar del cambio de clave: vacía sus campos.
   * @returns Nada. */
  limpiarClave(): void {
    this.claves.reset();
    this.mensajeClave = '';
  }
}
