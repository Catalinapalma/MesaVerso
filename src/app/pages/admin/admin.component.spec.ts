import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminComponent } from './admin.component';
import { CatalogoService } from '../../services/catalogo.service';
import { CuentasService } from '../../services/cuentas.service';
import { Juego } from '../../models/juego';

const JUEGO: Juego = {
  id: 1,
  nombre: 'Catan',
  categoria: 'Estrategia',
  precio: 34990,
  precioOferta: null,
  stock: 8,
  imagen: 'img/catan.png',
  descripcion: 'Comercia y construye.'
};

describe('AdminComponent · productos', () => {
  let fixture: ComponentFixture<AdminComponent>;
  let componente: AdminComponent;
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.setItem('mv_s4_rol', 'administrador');
    localStorage.removeItem('mv_s4_cuentas');
    localStorage.removeItem('mv_s4_clientes');
    localStorage.removeItem('mv_s4_usuarios');
    localStorage.removeItem('mv_s4_carritos');
    localStorage.removeItem('mv_s4_correosEliminados');
    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    fixture = TestBed.createComponent(AdminComponent);
    componente = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem('mv_s4_rol');
    localStorage.removeItem('mv_s4_cuentas');
    localStorage.removeItem('mv_s4_clientes');
    localStorage.removeItem('mv_s4_usuarios');
    localStorage.removeItem('mv_s4_carritos');
    localStorage.removeItem('mv_s4_correosEliminados');
  });

  function completarFormulario(imagen: string): void {
    componente.formulario.setValue({
      nombre: 'Juego nuevo',
      categoria: 'Familiares',
      precio: 12000,
      precioOferta: '',
      stock: 4,
      imagen,
      descripcion: 'Una partida nueva.'
    });
  }

  function cargarCatalogo(): void {
    const catalogo = TestBed.inject(CatalogoService);
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    fixture.detectChanges();
  }

  function abrirModal(): void {
    componente.solicitarEliminarJuego(JUEGO);
    fixture.detectChanges();
  }

  it('muestra la imagen predeterminada y persiste ese valor mediante POST cuando se deja vacío', () => {
    completarFormulario('');
    fixture.detectChanges();
    const preview: HTMLImageElement = fixture.nativeElement.querySelector('.image-preview img');
    expect(preview.getAttribute('src')).toBe('/img/juego-predeterminado.svg');
    expect(componente.formulario.controls.imagen.valid).toBeTrue();

    componente.guardarJuego();
    const request = http.expectOne('/api/juegos');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.imagen).toBe('img/juego-predeterminado.svg');
    request.flush({ ...request.request.body, id: 13 });
    expect(componente.mensaje).toContain('creado');
  });

  it('guarda sin oferta cuando el input numérico opcional se vacía', () => {
    completarFormulario('');
    fixture.detectChanges();
    const precioOferta: HTMLInputElement = fixture.nativeElement.querySelector('#nOferta');
    precioOferta.value = '';
    precioOferta.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(componente.formulario.valid).toBeTrue();
    expect(componente.formulario.controls.precioOferta.value).toBeNull();

    componente.guardarJuego();
    const request = http.expectOne('/api/juegos');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.precioOferta).toBeNull();
    request.flush({ ...request.request.body, id: 14 });
    expect(componente.mensaje).toContain('creado');
  });

  it('conserva una imagen local al editar y envía la nueva URL mediante PUT', () => {
    const catalogo = TestBed.inject(CatalogoService);
    catalogo.cargar().subscribe();
    http.expectOne('/api/juegos').flush([JUEGO]);
    componente.editar(JUEGO);
    expect(componente.formulario.controls.imagen.value).toBe('img/catan.png');
    completarFormulario('https://cdn.example.com/catan-edicion.webp');

    componente.guardarJuego();
    const request = http.expectOne('/api/juegos/1');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.imagen).toBe('https://cdn.example.com/catan-edicion.webp');
    request.flush({ ...JUEGO, imagen: request.request.body.imagen });
    expect(componente.mensaje).toContain('actualizado');
  });

  it('rechaza URL no permitida y no envía POST al backend', () => {
    completarFormulario('javascript:alert(1)');
    expect(componente.formulario.controls.imagen.hasError('imagenInvalida')).toBeTrue();
    componente.guardarJuego();
    http.expectNone('/api/juegos');
    expect(componente.mensaje).toContain('Revisa los datos');
  });

  it('abre el modal con el producto correcto', () => {
    cargarCatalogo();
    const boton: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-eliminar-juego"]');
    boton.click();
    fixture.detectChanges();

    const modal: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(modal).not.toBeNull();
    expect(modal.textContent).toContain('Catan');
    expect(modal.textContent).toContain(
      '¿Estás seguro de que deseas eliminar este producto del catálogo? Esta acción no se puede deshacer'
    );
  });

  it('cancela sin ejecutar una solicitud DELETE', () => {
    abrirModal();
    const cancelar: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-cancelar-eliminacion"]');
    cancelar.click();
    fixture.detectChanges();

    http.expectNone('/api/juegos/1');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('confirma y ejecuta una única eliminación', () => {
    abrirModal();
    const confirmar: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-confirmar-eliminacion"]');
    confirmar.click();

    const request = http.expectOne('/api/juegos/1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(componente.mensaje).toBe('Juego eliminado del catálogo.');
  });

  it('mantiene el modal abierto ante errores y permite reintentar', () => {
    abrirModal();
    componente.confirmarEliminacion();
    http.expectOne('/api/juegos/1').flush('Fallo', { status: 500, statusText: 'Server Error' });
    http.expectOne('/api/juegos').flush([JUEGO]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(componente.modalError).toContain('No se pudo eliminar el producto');
    expect(componente.modalEliminando).toBeFalse();

    componente.confirmarEliminacion();
    const reintento = http.expectOne('/api/juegos/1');
    expect(reintento.request.method).toBe('DELETE');
    reintento.flush(null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('evita solicitudes duplicadas mientras la eliminación está en proceso', () => {
    abrirModal();
    componente.confirmarEliminacion();
    fixture.detectChanges();

    const cancelar: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-cancelar-eliminacion"]');
    const confirmar: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-confirmar-eliminacion"]');
    expect(cancelar.disabled).toBeTrue();
    expect(confirmar.disabled).toBeTrue();

    const request = http.expectOne('/api/juegos/1');
    componente.confirmarEliminacion();
    http.expectNone('/api/juegos/1');
    request.flush(null);
  });

  it('abre el modal de cuenta con el nombre correcto', () => {
    componente.solicitarEliminarCuenta('cliente@correo.cl', 'Cliente Cuenta');
    fixture.detectChanges();

    const modal: HTMLElement = fixture.nativeElement.querySelector('#titulo-eliminar-cuenta')
      ?.closest('[role="dialog"]');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('Cliente Cuenta');
  });

  it('cancela la eliminación de cuenta sin modificar datos', async () => {
    const cuentas = TestBed.inject(CuentasService);
    await cuentas.registrarCliente({
      correo: 'cancelar@correo.cl',
      nombre: 'Cancelar Cuenta',
      telefono: '',
      direccion: ''
    }, 'Clave123');
    componente.solicitarEliminarCuenta('cancelar@correo.cl', 'Cancelar Cuenta');
    fixture.detectChanges();

    const cancelar: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-cancelar-cuenta"]');
    cancelar.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#titulo-eliminar-cuenta')).toBeNull();
    expect(await cuentas.verificar('cancelar@correo.cl', 'Clave123')).not.toBeNull();
  });

  it('confirma la eliminación completa y cierra el modal', async () => {
    const cuentas = TestBed.inject(CuentasService);
    await cuentas.registrarCliente({
      correo: 'borrar@correo.cl',
      nombre: 'Borrar Cuenta',
      telefono: '',
      direccion: ''
    }, 'Clave123');
    componente.solicitarEliminarCuenta('borrar@correo.cl', 'Borrar Cuenta');
    fixture.detectChanges();

    const confirmar: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-confirmar-cuenta"]');
    confirmar.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#titulo-eliminar-cuenta')).toBeNull();
    expect(await cuentas.verificar('borrar@correo.cl', 'Clave123')).toBeNull();
    expect(componente.mensaje).toContain('pedidos históricos');
  });

  it('mantiene el modal abierto si intenta eliminar una cuenta protegida', () => {
    componente.solicitarEliminarCuenta('admin@mesaverso.cl', 'Administradora MesaVerso');
    fixture.detectChanges();

    const confirmar: HTMLButtonElement =
      fixture.nativeElement.querySelector('[data-testid="btn-confirmar-cuenta"]');
    confirmar.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#titulo-eliminar-cuenta')).not.toBeNull();
    expect(componente.modalCuentaError).toContain('administrativa está protegida');
  });
});
