import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CUENTAS_DEMO } from '../../data/datos-iniciales';
import { SesionService } from '../../services/sesion.service';
import { mensajeError } from '../../validadores';

/** S5 · Inicio de sesión con FORMULARIO REACTIVO. Ambos campos son obligatorios
 * y el correo debe tener formato válido. Acepta las cuentas de demostración y las cuentas registradas. */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html'
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);
  readonly cuentas = CUENTAS_DEMO;

  mensaje = '';
  alerta = '';
  /** Indica si la clave se muestra como texto. */
  ver: Record<string, boolean> = {};

  readonly formulario = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    clave: ['', [Validators.required]]
  });

  /** Devuelve el mensaje de error de un campo, o cadena vacía si no hay error que mostrar.
   * @param campo Nombre del control dentro del formulario.
   * @param etiqueta Texto que aparece en el mensaje.
   * @returns Mensaje de error o cadena vacía. */
  /** Muestra u oculta la clave escrita.
   * @param campo Nombre del control (clave).
   * @returns Nada; cambia el estado visible del campo. */
  alternarVer(campo: string): void { this.ver[campo] = !this.ver[campo]; }

  mensajeDe(campo: string, etiqueta: string): string {
    return mensajeError(this.formulario.get(campo), etiqueta);
  }

  /** Botones "Usar esta cuenta": rellena el formulario con los datos de prueba. */
  usar(correo: string, clave: string): void {
    this.formulario.setValue({ correo, clave });
    this.mensaje = '';
    this.alerta = '';
  }

  /** Evento Enviar: primero valida; solo después comprueba la cuenta. */
  async entrar(): Promise<void> {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      this.alerta = 'Revisa los campos obligatorios antes de iniciar sesión.';
      return;
    }
    const { correo, clave } = this.formulario.getRawValue();
    if (!(await this.sesion.entrar(correo, clave))) {
      this.alerta = '';
      this.mensaje = 'Correo o contraseña no coinciden con una cuenta de prueba.';
      return;
    }
    // El administrador va al panel; el cliente, a la tienda.
    this.router.navigateByUrl(this.sesion.esAdmin ? '/admin' : '/');
  }

  /** Evento Limpiar: vacía los campos y los mensajes. */
  limpiar(): void {
    this.formulario.reset();
    this.mensaje = '';
    this.alerta = '';
  }
}
