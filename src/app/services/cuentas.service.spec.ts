import { TestBed } from '@angular/core/testing';
import { CuentasService } from './cuentas.service';
import { PersonasService } from './personas.service';
import { StorageService } from './storage.service';

describe('CuentasService · registro e inicio de sesión (S6)', () => {
  let servicio: CuentasService;

  beforeEach(() => {
    localStorage.removeItem('mv_s4_cuentas');
    localStorage.removeItem('mv_s4_clientes');
    localStorage.removeItem('mv_s4_usuarios');
    localStorage.removeItem('mv_s4_carritos');
    localStorage.removeItem('mv_s4_correosEliminados');
    localStorage.removeItem('mv_s4_pedidos');
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(CuentasService);
  });

  afterEach(() => {
    localStorage.removeItem('mv_s4_cuentas');
    localStorage.removeItem('mv_s4_clientes');
    localStorage.removeItem('mv_s4_usuarios');
    localStorage.removeItem('mv_s4_carritos');
    localStorage.removeItem('mv_s4_correosEliminados');
    localStorage.removeItem('mv_s4_pedidos');
  });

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

  it('el registro crea una cuenta, cliente y usuario coherentes con correo normalizado', async () => {
    const personas = TestBed.inject(PersonasService);

    await servicio.registrarCliente({
      correo: 'NUEVA@Correo.cl',
      nombre: '  Nueva Persona  ',
      telefono: '123',
      direccion: 'Dirección'
    }, 'Clave123');

    expect(servicio.registradas()[0].correo).toBe('nueva@correo.cl');
    expect(personas.clientes().find(c => c.correo === 'nueva@correo.cl')?.nombre).toBe('Nueva Persona');
    expect(personas.usuarios().find(u => u.correo === 'nueva@correo.cl')?.nombre).toBe('Nueva Persona');
  });

  it('evita registrar dos veces el mismo correo', async () => {
    const datos = {
      correo: 'duplicada@correo.cl',
      nombre: 'Duplicada',
      telefono: '',
      direccion: ''
    };
    await servicio.registrarCliente(datos, 'Clave123');

    await expectAsync(servicio.registrarCliente(datos, 'Otra123'))
      .toBeRejectedWithError(/ya está registrado o fue eliminado/);
  });

  it('sincroniza el nombre entre perfil, usuario y cuenta', async () => {
    const personas = TestBed.inject(PersonasService);
    await servicio.registrarCliente({
      correo: 'perfil@correo.cl',
      nombre: 'Nombre anterior',
      telefono: '',
      direccion: ''
    }, 'Clave123');

    personas.guardarPerfil('perfil@correo.cl', {
      nombre: 'Nombre actualizado',
      telefono: '999',
      direccion: 'Nueva dirección'
    });
    expect(servicio.actualizarNombre('perfil@correo.cl', 'Nombre actualizado')).toBeTrue();

    expect(personas.perfil('perfil@correo.cl')).toEqual({
      nombre: 'Nombre actualizado',
      telefono: '999',
      direccion: 'Nueva dirección'
    });
    expect(personas.usuarios().find(u => u.correo === 'perfil@correo.cl')?.nombre)
      .toBe('Nombre actualizado');
    expect(servicio.registradas().find(c => c.correo === 'perfil@correo.cl')?.nombre)
      .toBe('Nombre actualizado');
  });

  it('elimina cuenta, fichas y carrito sin borrar pedidos históricos', async () => {
    const personas = TestBed.inject(PersonasService);
    const correo = 'eliminada@correo.cl';
    await servicio.registrarCliente({
      correo,
      nombre: 'Eliminada',
      telefono: '',
      direccion: ''
    }, 'Clave123');
    localStorage.setItem('mv_s4_carritos', JSON.stringify({ [correo]: [{ id: 1, cantidad: 2 }] }));
    localStorage.setItem('mv_s4_pedidos', JSON.stringify([{ id: 8, correo }]));

    expect(servicio.eliminarCuenta(correo)).toBeTrue();

    expect(await servicio.verificar(correo, 'Clave123')).toBeNull();
    expect(personas.clientes().some(c => c.correo === correo)).toBeFalse();
    expect(personas.usuarios().some(u => u.correo === correo)).toBeFalse();
    expect(JSON.parse(localStorage.getItem('mv_s4_carritos') ?? '{}')[correo]).toBeUndefined();
    expect(JSON.parse(localStorage.getItem('mv_s4_pedidos') ?? '[]')[0].correo).toBe(correo);
    expect(servicio.correoOcupado(correo)).toBeTrue();
    await expectAsync(servicio.registrarCliente({
      correo,
      nombre: 'Nueva cuenta',
      telefono: '',
      direccion: ''
    }, 'Clave123')).toBeRejectedWithError(/ya está registrado o fue eliminado/);
  });

  it('una cuenta demo eliminada no puede volver a autenticarse', async () => {
    expect(servicio.eliminarCuenta('cliente@mesaverso.cl')).toBeTrue();
    expect(servicio.correoOcupado('cliente@mesaverso.cl')).toBeTrue();
    expect(await servicio.verificar('cliente@mesaverso.cl', 'Cliente123!')).toBeNull();
  });

  it('protege la cuenta administrativa predefinida', () => {
    expect(servicio.eliminarCuenta('admin@mesaverso.cl')).toBeFalse();
    expect(servicio.correoOcupado('admin@mesaverso.cl')).toBeTrue();
  });

  it('el restablecimiento limpia el registro de correos eliminados', () => {
    const storage = TestBed.inject(StorageService);
    localStorage.setItem('mv_s4_correosEliminados', JSON.stringify(['eliminada@correo.cl']));

    storage.restablecer();

    expect(localStorage.getItem('mv_s4_correosEliminados')).toBeNull();
  });
});
