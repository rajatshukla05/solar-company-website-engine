declare module 'multer' {
  interface Options {
    storage?: unknown;
    limits?: {
      files?: number;
      fields?: number;
      fileSize?: number;
      fieldSize?: number;
    };
  }
  interface Multer {
    single(fieldname: string): import('express').RequestHandler;
  }
  function multer(options?: Options): Multer;
  namespace multer {
    class MulterError extends Error {
      code: string;
      field?: string;
    }
    function memoryStorage(): unknown;
  }
  export = multer;
}

declare module 'pdfkit' {
  class PDFDocument {
    constructor(options?: { size?: string; margin?: number });
    pipe(stream: import('node:stream').Writable): import('node:stream').Writable;
    fillColor(color: string): this;
    fontSize(size: number): this;
    text(text: string): this;
    moveDown(lines?: number): this;
    end(): void;
  }
  export default PDFDocument;
}
