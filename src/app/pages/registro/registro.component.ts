import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PersonasService } from '../../services/personas.service';
import { CuentasService } from '../../services/cuentas.service';
import { clavesCoinciden, edadMinima13, mensajeError, noSoloEspacios } from '../../validadores';

/** S5 · Registro con FORMULARIO REACTIVO (FormGroup + FormBuilder).
 * Reglas: campos obligatorios, correo válido, clave de 6 a 18 con mayúscula y número,
 * claves iguales, edad mínima de 13 años. La dirección es opcional.
 * La clave se guarda solo como hash con sal (ver CuentasService). */
@Component({
  selector: 'app-registro',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './registro.component.html'
})
export class RegistroComponent {
  private readonly fb = inject(FormBuilder);
  private readonly personas = inject(PersonasService);
  private readonly cuentas = inject(CuentasService);

  mensaje = '';
  alerta = '';
  /** Indica qué campos de clave están visibles (true = se ve el texto). */
  ver: Record<string, boolean> = {};

  /** nonNullable: al limpiar, cada campo vuelve a ser texto vacío y no null. */
  readonly formulario = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, noSoloEspacios]],
    correo: ['', [Validators.required, Validators.email]],
    clave: ['', [
      Validators.required,
      Validators.minLength(6),
      Validators.maxLength(18),
      // Al menos una mayúscula (incluidas vocales acentuadas y Ñ) y un dígito.
      Validators.pattern(/^(?=.*[A-ZÁÉÍÓÚÜÑ])(?=.*[0-9]).+$/)
    ]],
    repeticion: ['', [Validators.required]],
    nacimiento: ['', [Validators.required, edadMinima13]],
    telefono: ['', [Validators.required]],
    direccion: ['']
  }, { validators: clavesCoinciden });

  /** Muestra u oculta el texto de un campo de clave.
   * @param campo Nombre del control (clave o repeticion).
   * @returns Nada; cambia el estado visible del campo. */
  alternarVer(campo: string): void { this.ver[campo] = !this.ver[campo]; }

  /** Mensaje del campo indicado (vacío si no hay error que mostrar).
   * @param campo Nombre del control dentro del formulario.
   * @param etiqueta Texto que aparece en el mensaje.
   * @returns Mensaje de error o cadena vacía. */
  mensajeDe(campo: string, etiqueta: string): string {
    return mensajeError(this.formulario.get(campo), etiqueta);
  }

  /** Solo se muestra cuando la repetición ya fue escrita y no coincide. */
  get clavesDistintas(): boolean {
    return this.formulario.hasError('clavesDistintas') && this.formulario.controls.repeticion.touched;
  }

  /** Evento Enviar: valida, comprueba que el correo esté libre y crea la cuenta.
   * @returns Promesa que se resuelve al terminar el registro. */
  async enviar(): Promise<void> {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      this.mensaje = '';
      this.alerta = 'Hay datos incorrectos. Revisa los mensajes en rojo antes de continuar.';
      return;
    }
    const datos = this.formulario.getRawValue();
    if (this.cuentas.correoOcupado(datos.correo)) {
      this.mensaje = '';
      this.alerta = 'Ese correo ya está registrado. Usa otro correo o inicia sesión.';
      return;
    }
    const nombre = datos.nombre.trim();
    this.personas.agregarCliente({
      nombre, correo: datos.correo, telefono: datos.telefono, direccion: datos.direccion
    });
    await this.cuentas.registrar(datos.correo, nombre, datos.clave);
    this.alerta = '';
    this.mensaje = `Cuenta creada para ${nombre}. Ya puedes iniciar sesión con tu correo y tu clave.`;
  }

  /** Evento Limpiar: devuelve todos los campos y mensajes a su estado inicial. */
  limpiar(): void {
    this.formulario.reset();
    this.mensaje = '';
    this.alerta = '';
  }
}
