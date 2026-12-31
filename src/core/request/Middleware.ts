import type { HttpHandler, HttpRequest, HttpResponse } from "../http/index.js";
import { internalServerError } from "./RequestPipeline.js";

export type Middleware = (
  request: HttpRequest,
  next: () => Promise<HttpResponse>,
) => HttpResponse | Promise<HttpResponse>;

export function runMiddleware(
  chain: readonly Middleware[],
  handle: HttpHandler,
  request: HttpRequest,
): Promise<HttpResponse> {
  async function dispatch(index: number): Promise<HttpResponse> {
    const middleware = chain[index];
    let open = true;
    try {
      if (!middleware) return await handle(request);
      return await middleware(request, () => {
        if (!open) return Promise.resolve(internalServerError());
        open = false;
        return dispatch(index + 1);
      });
    } catch {
      return internalServerError();
    } finally {
      open = false;
    }
  }
  return dispatch(0);
}
