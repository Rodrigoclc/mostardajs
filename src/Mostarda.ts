import type {
  Controller,
  HttpHandler,
  RequestPipelineOptions,
} from "./core/index.js";
import { registerControllers } from "./decorators/registerControllers.js";
import { registerBatch, Router } from "./routing/Router.js";

export class Mostarda {
  readonly handle: HttpHandler;

  private constructor(private readonly router: Router) {
    this.handle = router.handle;
  }

  static create(options?: RequestPipelineOptions): Mostarda {
    return new Mostarda(new Router(options));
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
