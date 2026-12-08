import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { routes } from './app.routes';

/** S4 · Configuración global: activa el enrutador con las rutas de app.routes.ts. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    // S7 · Habilita HttpClient para consumir archivos JSON y APIs.
    provideHttpClient()
  ]
};
