import {
  createControllerHandler,
  type Controller,
  type ApiResponse,
  type ControllerAction,
} from "../core/controller/index.js";
import {
  bindRequest,
  type RequestBinding,
} from "../core/binding/bindRequest.js";
import type { RequestHandler } from "../core/request/index.js";
import { isSchema, type Dto } from "../core/binding/contracts.js";
import { checkDto } from "../core/binding/validation.js";
import type { Router } from "../routing/Router.js";
import { actionRoutes, controllerPrefixes } from "./metadata.js";

function boundHandler(
  controller: Controller,
  action: (
    this: Controller,
    input: unknown,
  ) => ApiResponse | Promise<ApiResponse>,
  binding: RequestBinding,
): RequestHandler {
  return async (request) => {
    const { issues, input } = await bindRequest(binding, request);
    if (issues.length)
      return {
        statusCode: 422,
        body: {
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed.",
            issues,
          },
        },
      };
    return action.call(controller, input);
  };
}

function joinPaths(prefix: string, path: string): string {
  if (prefix === "/") {
    return path;
  }

  return path === "/" ? prefix : `${prefix}${path}`;
}

/**
 * Register decorated methods on explicitly supplied controller instances.
 * Only methods declared on the concrete controller prototype are registered.
 */
export function registerControllers(
  router: Router,
  ...controllers: Controller[]
): Router {
  const checked = new Set<Dto>();
  for (const controller of controllers) {
    const prototype = Object.getPrototypeOf(controller) as object;
    const constructor = Object.getOwnPropertyDescriptor(
      prototype,
      "constructor",
    )?.value as Function | undefined;
    const prefix =
      constructor === undefined
        ? undefined
        : controllerPrefixes.get(constructor);

    if (prefix === undefined) {
      throw new Error("Controller must be decorated with @ApiController().");
    }

    for (const key of Reflect.ownKeys(prototype)) {
      const action = Object.getOwnPropertyDescriptor(prototype, key)?.value;

      if (typeof action !== "function") {
        continue;
      }

      for (const route of actionRoutes.get(action) ?? []) {
        for (const contract of Object.values(route.binding?.sources ?? {})) {
          if (!isSchema(contract) && !checked.has(contract)) {
            checkDto(contract);
            checked.add(contract);
          }
        }
        router.register(
          route.method,
          joinPaths(prefix, route.path),
          route.binding
            ? boundHandler(controller, action, route.binding)
            : createControllerHandler(
                controller,
                action as ControllerAction<Controller>,
              ),
          route.binding,
        );
      }
    }
  }

  return router;
}
