/**
 * Ruta del catálogo REST; el proxy local y Nginx la reenvían a JSON Server.
 * Es relativa para que los entornos puedan configurarla sin cambiar Angular.
 * En desarrollo, el proxy quita `/api` y dirige la solicitud a JSON Server;
 * en Docker, NGINX la reenvía al servicio `api`.
 * Mantenerla relativa permite usar el mismo frontend en ambos entornos.
 */
export const API_JUEGOS_URL = '/api/juegos';
