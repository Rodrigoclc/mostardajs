import type { HttpHandler, HttpServer } from "../../core/http/index.js";
import { NodeHttpAdapter } from "./NodeHttpAdapter.js";

/** Start a Node listener with a standalone handler. Reject if startup fails. */
export function serve(
  app: { readonly handle: HttpHandler },
  port: number,
): Promise<HttpServer> {
  return new NodeHttpAdapter().listen(port, app.handle);
}
