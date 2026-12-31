# Mostarda JS Roadmap

This roadmap describes capability milestones, not release dates. The order may evolve as implementation exposes new architectural constraints.

## Phase 0 — Project foundation ✅

Establish the repository, development conventions, public vision, and initial architectural boundaries.

- Repository initialized as open source under the MIT license
- TypeScript project configured as ESM
- Minimum Node.js version defined as 22
- Single-package strategy established
- Runtime-neutral core and runtime adapter boundaries established
- Initial source structure established
- Project vision and architectural principles documented
- Contribution guidelines documented
- Bug and feature issue templates added
- Semantic Versioning adopted, beginning with the `0.x` development line
- Conventional Commits adopted

## Phase 1 — Core contracts

Define the runtime-neutral contracts that the rest of Mostarda JS will depend on.

Expected capabilities:

- Application bootstrap contract
- HTTP adapter contract
- Internal HTTP request contract
- Internal HTTP response contract
- Clear dependency direction between the core and runtime adapters
- Unit tests for core contracts where behavior exists

No Node.js or Bun-specific HTTP implementation should leak into the core.

## Phase 2 — HTTP adapters

Implement the first runtime integrations while preserving the contracts from Phase 1.

Expected capabilities:

- Node.js adapter built on `node:http`
- Bun adapter built on `Bun.serve()` ([#20](https://github.com/Rodrigoclc/mostardajs/issues/20), independent of Phases 7.1, 7.2 and 8)
- AWS Lambda adapter (`mostardajs/lambda`) translating Function URL / HTTP API payload v2 events
- Request and response translation between runtime APIs and Mostarda JS contracts
- Runtime compatibility tests

## Phase 3 — Routing

Introduce Mostarda JS's runtime-neutral routing model.

Expected capabilities:

- HTTP method definitions
- Route definitions and registry
- Static route matching
- Path parameter matching
- Duplicate route detection
- Runtime adapters delegating requests to the router

## Phase 4 — Request pipeline

Convert raw HTTP input into application-friendly data before invoking application handlers.

Expected capabilities:

- JSON body parsing
- Query parameter parsing
- Path parameter extraction
- Header access
- Request binding
- Response serialization
- Central error handling
- Body limits and malformed request handling

## Phase 5 — Controllers ✅

Introduce the object-oriented application model.

Expected capabilities:

- Base `Controller`
- `ApiResponse<T>` contract
- Controller invocation
- Standard response helpers such as `ok`, `created`, `notFound`, and `noContent`
- Controllers isolated from runtime-specific HTTP APIs

## Phase 6 — Decorators

Reach the initial target developer experience.

Expected capabilities:

- `@ApiController()`
- `@Get()`
- `@Post()`
- `@Put()`
- `@Patch()`
- `@Delete()`
- Decorator metadata translated into route definitions
- Explicit controller instance registration (`registerControllers`)

Phase 6 introduced decorated actions using `RequestContext<T>`. Phase 7 added direct DTO parameters and runtime validation.

## Phase 7 — DTO binding and validation ✅

Completed in 0.2.0 ([#21](https://github.com/Rodrigoclc/mostardajs/issues/21)). Context-only actions remain supported.

- Bind direct DTOs by HTTP method or declare named sources with `defineRequest`.
- Use runtime class references, standard decorators and external Standard Schema validators. No compiler plugin is required.
- Delegate conversion and defaults to schemas and report safe validation issues.
- Share resolved source and field metadata with documentation tooling.

See [DTO binding and validation](./README.md#dto-binding-and-validation) for examples, error handling and limitations.

## Phase 7.1 — Fluent application bootstrap

Planned sequence: [7.1 — Bootstrap (#24)](https://github.com/Rodrigoclc/mostardajs/issues/24) → [7.2 — Middleware and plugins (#25)](https://github.com/Rodrigoclc/mostardajs/issues/25) → [8 — OpenAPI (#22)](https://github.com/Rodrigoclc/mostardajs/issues/22).

Phase 7.1 is implemented in this branch. See the [runnable examples](./README.md#fluent-bootstrap-unreleased). Phase 7.2 is also implemented in this branch. See the [extension example](./README.md#middleware-and-plugins-unreleased). Neither API is available in 0.2.0.

Build the application once and choose how to run it at the entry point. Importing the app must work without opening a port or loading `node:http`.

```ts
// src/app.ts
import { Mostarda } from "mostardajs";
import { UserController } from "./controllers/UserController.js";
import { ProductController } from "./controllers/ProductController.js";

export const app = Mostarda.create().addControllers([
  new UserController(),
  new ProductController(),
]);
```

Use `addController(instance)` to register one controller at a time. Construct instances and inject dependencies explicitly. Keep the existing `Router`, duplicate-route checks, binding and validation rules. Preserve the 0.2.0 APIs without adding a DI container or controller discovery.

```ts
// src/server.ts
import { serve } from "mostardajs/node";
import { app } from "./app.js";

const server = await serve(app, 3000);
```

The returned `HttpServer` supports `await server.close()`. Tests can call `await app.handle(request)` directly. Lambda can use the same standalone `HttpHandler` without starting a server.

```ts
// src/lambda.ts
import { toLambdaHandler } from "mostardajs/lambda";
import { app } from "./app.js";

export const handler = toLambdaHandler(app.handle);
```

Verify type safety, isolated applications, listener shutdown and equivalent behavior across direct, Node.js and Lambda calls. Mostarda Cloud could consume `app.handle` later. CLI and hosting changes are outside this phase.

## Phase 7.2 — Middleware and plugins

Build on Phase 7.1 with a chainable `use()`. Middleware runs per request. Plugins configure an application, for example by registering routes.

```ts
app.use(cors()).use(logger()).use(swagger());
```

The names illustrate composition only. Phase 7.2 delivers the extension contracts and lifecycle. It does not ship CORS, a logger or Swagger UI.

Functions wrap each request in registration order and observe responses in reverse. Plugins install routes synchronously and atomically once per application. The first request closes `use`. See the [plugin lifecycle](./README.md#plugin-lifecycle) for setup failures, duplicate registration and isolation.

## Phase 8 — OpenAPI

[Issue #22](https://github.com/Rodrigoclc/mostardajs/issues/22) uses the Phase 7 metadata and depends on the Phase 7.2 plugin contract.

Generate API documentation from the same application metadata used by routing and validation.

Expected capabilities:

- OpenAPI document generation
- Request schemas
- Response schemas
- Route and status metadata
- Documentation endpoint
- Optional Swagger UI integration delivered as a plugin

## Versioning

Mostarda JS follows [Semantic Versioning](https://semver.org/).

During the `0.x` series, the framework is considered experimental and public APIs may evolve quickly. Breaking changes must still be documented clearly.
