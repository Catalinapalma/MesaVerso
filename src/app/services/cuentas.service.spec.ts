import { TestBed } from '@angular/core/testing';
import { CuentasService } from './cuentas.service';

describe('CuentasService · registro e inicio de sesión (S6)', () => {
  let servicio: CuentasService;

  beforeEach(() => {
    localStorage.removeItem('mv_s4_cuentas');
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(CuentasService);
  });

  afterEach(() => localStorage.removeItem('mv_s4_cuentas'));

  it('una cuenta registrada puede iniciar sesión y la clave equivocada no', async () => {
    // Arrange: registramos una cuenta nueva con su clave.
    await servicio.registrar('nueva@correo.cl', 'Nueva Persona', 'Clave123');
    // Act
    const correcta = await servicio.verificar('nueva@correo.cl', 'Clave123');
    const incorrecta = await servicio.verificar('nueva@correo.cl', 'otra-clave');
    // Assert
    expect(correcta?.nombre).toBe('Nueva Persona');
    expect(incorrecta).toBeNull();
  });

  it('la clave no aparece en texto plano en localStorage', async () => {
    // Arrange + Act
    await servicio.registrar('privada@correo.cl', 'Privada', 'Clave123');
    const guardado = localStorage.getItem('mv_s4_cuentas') ?? '';
    // Assert
    expect(guardado).not.toContain('Clave123');
  });

  it('cambiarClave() solo cambia la clave si la actual es correcta', async () => {
    // Arrange
    await servicio.registrar('cambio@correo.cl', 'Cambio', 'Clave123');
    // Act
    const conClaveMala = await servicio.cambiarClave('cambio@correo.cl', 'otra-clave', 'Nueva456');
    const conClaveBuena = await servicio.cambiarClave('cambio@correo.cl', 'Clave123', 'Nueva456');
    // Assert
    expect(conClaveMala).toBeFalse();
    expect(conClaveBuena).toBeTrue();
    expect(await servicio.verificar('cambio@correo.cl', 'Nueva456')).not.toBeNull();
    expect(await servicio.verificar('cambio@correo.cl', 'Clave123')).toBeNull();
  });

  it('correoOcupado() detecta un correo que ya tiene cuenta demo', () => {
    // Arrange: el correo demo ya existe.
    // Act
    const ocupado = servicio.correoOcupado('CLIENTE@mesaverso.cl');
    // Assert
    expect(ocupado).toBeTrue();
  });
});
