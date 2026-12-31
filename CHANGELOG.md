# Changelog

## 0.3.1 — 2026-12-31

### Package discovery and documentation

- Updated the package description and added 15 npm keywords covering TypeScript, HTTP APIs, decorators, controllers, validation, middleware and serverless applications.
- Added linked README badges for the npm version, monthly downloads, MIT license and supported Node.js versions.

The runtime, public API and dependencies are unchanged from 0.3.0. No application changes are required.

## 0.3.0 — 2026-12-31

### Fluent application bootstrap ([#26](https://github.com/Rodrigoclc/mostardajs/pull/26))

Create one application for direct calls, Node.js and AWS Lambda. Each app owns its router. Pass existing router options to `Mostarda.create()` and inject dependencies when constructing controllers. Register one instance with `addController` or an atomic batch with `addControllers`.

```ts
import { Mostarda } from "mostardajs";
import { UserController } from "./controllers/UserController.js";

export const app = Mostarda.create().addController(new UserController());
```

Importing the application opens no port. Call the detached `app.handle` directly or pass it to `toLambdaHandler` from `mostardajs/lambda`. In a separate Node.js entry point, import `serve` from `mostardajs/node` and call `const server = await serve(app, 3000)`. Startup errors reject the promise. Use `await server.close()` to release the port.

### Middleware and plugins ([#27](https://github.com/Rodrigoclc/mostardajs/pull/27))

Chain `app.use()` calls before the first request. Functions run per request. Objects with synchronous `setup` install routes once per plugin instance per app.

```ts
app
  .use(async (_, next) => {
    const response = await next();
    return { ...response, headers: { ...response.headers, "x-app": "demo" } };
  })
  .use({
    setup({ route }) {
      route("GET", "/health", () => ({ statusCode: 204 }));
    },
  });
```

- Middleware runs before routing and receives serialized responses in reverse order. Return or await `next()` once. To stop early, return a response without calling or scheduling `next()`. Work already started cannot be canceled. Middleware failures produce a generic 500.
- The first request closes `use`. Prepare async dependencies in advance. An error escaping setup or a conflict with existing app routes discards the batch. Rethrow a duplicate error caught inside setup to abort installation.

### Upgrading from 0.2.0

Existing manual routes, controllers, DTOs and adapters continue to work. The package remains ESM for Node.js 22+. CORS, logging and Swagger UI are outside this release. See the [runnable examples](https://github.com/Rodrigoclc/mostardajs/blob/v0.3.0/README.md#fluent-bootstrap).

## 0.2.0 — 2026-12-30

### Controller decorators ([#19](https://github.com/Rodrigoclc/mostardajs/pull/19))

- Use `@ApiController` and standard TypeScript method decorators for GET, HEAD, DELETE, POST, PUT, PATCH and OPTIONS.
- Register controller instances explicitly with `registerControllers`. Actions keep their instance as `this` and run through the existing router and request pipeline.

### DTO binding and validation ([#23](https://github.com/Rodrigoclc/mostardajs/pull/23))

- Pass a DTO class or schema directly to bind query data for GET, HEAD, DELETE and OPTIONS, or body data for POST, PUT and PATCH.
- Combine named sources with `defineRequest` and infer transformed outputs with `Input<typeof contract>`. A single-source map also keeps its key.
- Validate fields with `@Validate(schema)` or supply a complete Standard Schema v1 validator. Synchronous and asynchronous transforms, defaults and optional inputs are supported without a mandatory validation library.
- Return HTTP 422 with sanitized `error.issues` before calling the action. Malformed JSON, oversized bodies and unexpected errors retain their 400, 413 and 500 responses.

### Upgrading from 0.1.0

Existing manual routes and actions using `RequestContext` can stay unchanged. Adopt binding one action at a time. The package remains ESM for Node.js 22+ and includes Node.js and AWS Lambda adapters.

Use standard decorators with ES2022 field semantics. Only decorated DTO properties accept input. Undeclared keys fail validation on classes. Whole schemas control their own unknown-key policy. Registration constructs a temporary subclass per DTO, so keep constructors free of side effects. Redeclare validated fields with one new validator. Type-only refinements cannot be checked at runtime.

Bun support and OpenAPI generation remain planned.
