import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EncabezadoComponent } from './components/encabezado/encabezado.component';
import { CatalogoService } from './services/catalogo.service';

/** S4 · Componente raíz: la carcasa que queda fija mientras cambia la página.
 * El encabezado se escribe UNA vez aquí (en S3 estaba copiado en 15 HTML). */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, EncabezadoComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  readonly catalogo = inject(CatalogoService);

  ngOnInit(): void {
    this.recargarCatalogo();
  }

  recargarCatalogo(): void {
    this.catalogo.cargar().subscribe({
      error: error => console.error('No se pudo cargar el catálogo de MesaVerso:', error)
    });
  }
}
