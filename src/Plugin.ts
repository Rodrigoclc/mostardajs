import type { RequestHandler } from "./core/request/index.js";
import type { HttpMethod } from "./routing/HttpMethod.js";
import { registerBatch, Router } from "./routing/Router.js";

export interface PluginContext {
  route<TBody = unknown, TResponse = unknown>(
    method: HttpMethod,
    path: string,
    handler: RequestHandler<TBody, TResponse>,
  ): void;
}

export interface Plugin {
  // Unlike void, undefined excludes async callbacks.
  readonly setup: (context: PluginContext) => undefined;
}

export function installPlugin(router: Router, plugin: Plugin): void {
  const setup = plugin?.setup;
  if (typeof setup !== "function")
    throw new TypeError("Expected a plugin with setup().");

  const batch = new Router();
  let open = true;
  const context: PluginContext = {
    route(method, path, handler) {
      if (!open) throw new Error("Plugin registration is closed.");
      if (typeof handler !== "function")
        throw new TypeError("Expected a route handler.");
      batch.register(method, path, handler);
    },
  };

  try {
    const result: unknown = setup.call(plugin, context);
    if (result !== undefined) {
      // JavaScript callers can bypass the return type. Observe any rejection.
      void Promise.resolve(result).catch(() => {});
      throw new TypeError(
        "Plugin setup must be synchronous and return undefined.",
      );
    }
  } finally {
    open = false;
  }
  registerBatch(router, batch);
}
