import type {
  Controller,
  HttpHandler,
  Middleware,
  RequestPipelineOptions,
} from "./core/index.js";
import { runMiddleware } from "./core/request/Middleware.js";
import { registerControllers } from "./decorators/registerControllers.js";
import { registerBatch, Router } from "./routing/Router.js";

export class Mostarda {
  readonly #middleware: Middleware[] = [];
  #started = false;

  readonly handle: HttpHandler = (request) => {
    this.#started = true;
    if (!this.#middleware.length) return this.router.handle(request);
    return runMiddleware(this.#middleware, this.router.handle, request);
  };

  private constructor(private readonly router: Router) {}

  static create(options?: RequestPipelineOptions): Mostarda {
    return new Mostarda(new Router(options));
  }

  use(extension: Middleware): this {
    if (this.#started) throw new Error("Application has already started.");
    if (typeof extension !== "function")
      throw new TypeError("Expected middleware.");
    this.#middleware.push(extension);
    return this;
  }

  addController(instance: Controller): this {
    return this.addControllers([instance]);
  }

  addControllers(instances: readonly Controller[]): this {
    const batch = registerControllers(new Router(), ...instances);
    registerBatch(this.router, batch);
    return this;
  }
}
