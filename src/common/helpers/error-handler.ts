import type { ErrorRequestHandler } from 'express';
import HttpError from './http-error.js';

const parserErrors = new Map<string, { status: number; message: string }>([
  ['entity.parse.failed', { status: 400, message: 'Malformed JSON body' }],
  ['entity.too.large', { status: 413, message: 'Request body is too large' }],
  ['charset.unsupported', { status: 415, message: 'Unsupported request charset' }],
  ['encoding.unsupported', { status: 415, message: 'Unsupported request encoding' }],
  ['request.size.invalid', { status: 400, message: 'Invalid request body size' }],
  ['request.aborted', { status: 400, message: 'Request was aborted' }],
]);

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message, issues: error.issues });
    return;
  }

  if (error instanceof URIError) {
    res.status(400).json({ message: 'Invalid request path' });
    return;
  }

  if (error instanceof Error && 'type' in error && typeof error.type === 'string') {
    const parserError = parserErrors.get(error.type);
    if (parserError) {
      res.status(parserError.status).json({ message: parserError.message });
      return;
    }
  }

  console.error('Unhandled request error:', error);
  res.status(500).json({ message: 'Internal server error' });
};
