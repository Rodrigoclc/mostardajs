import type {
  Controller,
  HttpHandler,
  Middleware,
  RequestPipelineOptions,
} from "./core/index.js";
import { runMiddleware } from "./core/request/Middleware.js";
import { registerControllers } from "./decorators/registerControllers.js";
import { installPlugin, type Plugin } from "./Plugin.js";
import { registerBatch, Router } from "./routing/Router.js";

export class Mostarda {
  readonly #middleware: Middleware[] = [];
  readonly #installed = new WeakSet<Plugin>();
  #started = false;
  #configuring = false;

  #assertIdle(): void {
    if (this.#configuring)
      throw new Error("Cannot access the app during plugin setup.");
  }

  readonly handle: HttpHandler = (request) => {
    this.#assertIdle();
    this.#started = true;
    if (!this.#middleware.length) return this.router.handle(request);
    return runMiddleware(this.#middleware, this.router.handle, request);
  };

  private constructor(private readonly router: Router) {}

  static create(options?: RequestPipelineOptions): Mostarda {
    return new Mostarda(new Router(options));
  }

  use<T extends Middleware | Plugin>(
    extension: Exclude<T, Function & { setup: unknown }>,
  ): this {
    this.#assertIdle();
    if (this.#started) throw new Error("Application has already started.");
    this.#configuring = true;
    try {
      if (typeof extension === "function") {
        if ("setup" in extension)
          throw new TypeError("Middleware cannot also declare setup.");
        this.#middleware.push(extension);
      } else if (!this.#installed.has(extension)) {
        installPlugin(this.router, extension);
        this.#installed.add(extension);
      }
    } finally {
      this.#configuring = false;
    }
    return this;
  }

  addController(instance: Controller): this {
    return this.addControllers([instance]);
  }

  addControllers(instances: readonly Controller[]): this {
    this.#assertIdle();
    const batch = registerControllers(new Router(), ...instances);
    registerBatch(this.router, batch);
    return this;
  }
}
