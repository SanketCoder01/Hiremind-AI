export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

/** Wrap async route handlers so thrown errors reach the error middleware. */
export const ah =
  <Req = any, Res = any>(fn: (req: Req, res: Res, next: (e?: unknown) => void) => Promise<unknown>) =>
  (req: Req, res: Res, next: (e?: unknown) => void) =>
    fn(req, res, next).catch(next);
