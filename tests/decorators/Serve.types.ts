// Compile against the built package with Node types, without starting a server.
import { Mostarda, type HttpServer } from "mostardajs";
import { serve } from "mostardajs/node";
// @ts-expect-error The runtime-neutral entry point must not export serve.
import { serve as rootServe } from "mostardajs";

async function checkServe() {
  const app = Mostarda.create();
  const server: HttpServer = await serve(app, 3000);
  await server.close();
  await serve({ handle: app.handle }, 3000);
  // @ts-expect-error A standalone function has no handle property.
  await serve(app.handle, 3000);
  // @ts-expect-error A handler must return an HTTP response.
  await serve({ handle: () => "ok" }, 3000);
  // @ts-expect-error A handler must accept an HTTP request.
  await serve({ handle: (path: string) => ({ statusCode: 200 }) }, 3000);
  // @ts-expect-error Only numeric ports are accepted.
  await serve(app, "3000");
}
