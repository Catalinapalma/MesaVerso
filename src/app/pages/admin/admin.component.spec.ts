import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminComponent } from './admin.component';
import { CatalogoService } from '../../services/catalogo.service';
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

describe('AdminComponent · imagen de productos', () => {
  let fixture: ComponentFixture<AdminComponent>;
  let componente: AdminComponent;
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.setItem('mv_s4_rol', 'administrador');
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
});
