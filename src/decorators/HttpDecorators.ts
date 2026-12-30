import type {
  ApiResponse,
  Controller,
  ControllerAction,
} from "../core/controller/index.js";
import type { RequestBinding } from "../core/binding/bindRequest.js";
import {
  defineRequest,
  isSchema,
  type Input,
  type InputContract,
  type RequestDeclaration,
  type RequestSource,
} from "../core/binding/contracts.js";
import type { HttpMethod } from "../routing/HttpMethod.js";
import { compileRoutePattern } from "../routing/RouteMatcher.js";
import { actionRoutes } from "./metadata.js";

type BoundAction<C, T> = (
  this: C,
  input: T,
) => ApiResponse | Promise<ApiResponse>;
type BoundDecorator<T> = <C extends Controller>(
  action: BoundAction<C, T>,
  context: ClassMethodDecoratorContext<C, BoundAction<C, T>>,
) => void;

type ContextDecorator = <C extends Controller, B, R>(
  action: ControllerAction<C, B, R>,
  context: ClassMethodDecoratorContext<C, ControllerAction<C, B, R>>,
) => void;

type Checked<D> = D extends InputContract
  ? D
  : keyof D extends never
    ? never
    : keyof D extends RequestSource
      ? D
      : never;

function resolveBinding(
  method: HttpMethod,
  input: RequestDeclaration,
): RequestBinding {
  if (typeof input === "function" || isSchema(input)) {
    const direct =
      method === "POST" || method === "PUT" || method === "PATCH"
        ? "body"
        : "query";
    return Object.freeze({
      direct,
      sources: Object.freeze({ [direct]: input }),
    });
  }
  return Object.freeze({ direct: undefined, sources: defineRequest(input) });
}

function route(method: HttpMethod) {
  function decorate(path?: string): ContextDecorator;
  function decorate<const D extends RequestDeclaration>(
    input: D & Checked<D>,
  ): BoundDecorator<Input<D>>;
  function decorate<const D extends RequestDeclaration>(
    path: string,
    input: D & Checked<D>,
  ): BoundDecorator<Input<D>>;
  function decorate(
    first: string | RequestDeclaration = "/",
    second?: RequestDeclaration,
  ) {
    const path = typeof first === "string" ? first : "/";
    const input = typeof first === "string" ? second : first;
    compileRoutePattern(path);
    const binding =
      input === undefined ? undefined : resolveBinding(method, input);
    return function (
      action: Function,
      context: Pick<ClassMethodDecoratorContext, "static" | "private">,
    ) {
      if (context.static || context.private)
        throw new Error("HTTP decorators require public instance methods.");
      actionRoutes.set(action, [
        ...(actionRoutes.get(action) ?? []),
        { method, path, binding },
      ]);
    };
  }
  return decorate;
}
export const Get = route("GET");
export const Post = route("POST");
export const Put = route("PUT");
export const Patch = route("PATCH");
export const Delete = route("DELETE");
export const Head = route("HEAD");
export const Options = route("OPTIONS");
