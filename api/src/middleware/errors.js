import multer from 'multer';

// Errors with a status and a Spanish message that the apps can show as-is.
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function notFound(req, res) {
  res.status(404).json({ error: 'Ruta no encontrada.' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...err.extra });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'La foto pesa demasiado (máximo 15 MB).' : 'No se pudo leer la foto.';
    return res.status(400).json({ error: message });
  }
  // Constraint violations from PostgreSQL: a client sent data the schema
  // refuses. Never echo SQL details back.
  if (err?.code === '23514' || err?.code === '23503' || err?.code === '22P02' || err?.code === '22001') {
    return res.status(400).json({ error: 'Datos inválidos.' });
  }
  if (err?.code === '23505') {
    return res.status(409).json({ error: 'Ese registro ya existe.' });
  }
  // Client errors raised by Express itself (e.g. malformed JSON body).
  if (err?.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Solicitud inválida.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Ocurrió un error en el servidor. Intentá de nuevo.' });
}
