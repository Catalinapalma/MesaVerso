import { FormControl, FormGroup } from '@angular/forms';
import { edadMinima13, noSoloEspacios, ofertaMenorQueNormal } from './validadores';

/** Convierte una fecha a texto AAAA-MM-DD usando la hora local. */
function aTexto(fecha: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}`;
}

describe('validadores (S6)', () => {
  it('edadMinima13 rechaza a una persona que aún no cumple 13 años', () => {
    // Arrange: nació hace 12 años (hoy mismo).
    const nacio = new Date();
    nacio.setFullYear(nacio.getFullYear() - 12);
    const control = new FormControl(aTexto(nacio));
    // Act
    const error = edadMinima13(control);
    // Assert
    expect(error).toEqual({ edadMinima: true });
  });

  it('edadMinima13 acepta a una persona que cumplió 13 años ayer', () => {
    // Arrange: nació hace 13 años, con un día de margen.
    const nacio = new Date();
    nacio.setFullYear(nacio.getFullYear() - 13);
    nacio.setDate(nacio.getDate() - 1);
    const control = new FormControl(aTexto(nacio));
    // Act
    const error = edadMinima13(control);
    // Assert
    expect(error).toBeNull();
  });

  it('noSoloEspacios rechaza un nombre formado solo por espacios', () => {
    // Arrange
    const control = new FormControl('     ');
    // Act
    const error = noSoloEspacios(control);
    // Assert
    expect(error).toEqual({ soloEspacios: true });
  });

  it('ofertaMenorQueNormal rechaza un precio de oferta igual a cero', () => {
    // Arrange
    const grupo = new FormGroup({
      precio: new FormControl(1000),
      precioOferta: new FormControl(0)
    });
    // Act
    const error = ofertaMenorQueNormal(grupo);
    // Assert
    expect(error).toEqual({ ofertaInvalida: true });
  });

  it('ofertaMenorQueNormal acepta una oferta menor que el precio normal', () => {
    // Arrange
    const grupo = new FormGroup({
      precio: new FormControl(1000),
      precioOferta: new FormControl(800)
    });
    // Act
    const error = ofertaMenorQueNormal(grupo);
    // Assert
    expect(error).toBeNull();
  });
});
