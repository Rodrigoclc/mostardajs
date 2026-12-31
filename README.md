# Mostarda JS

[![npm version](https://img.shields.io/npm/v/mostardajs)](https://www.npmjs.com/package/mostardajs)
[![Monthly downloads](https://img.shields.io/npm/dm/mostardajs)](https://npm-stat.com/charts.html?package=mostardajs)
[![MIT license](https://img.shields.io/npm/l/mostardajs)](https://github.com/Rodrigoclc/mostardajs/blob/main/LICENSE)
[![Supported Node.js versions](https://img.shields.io/node/v/mostardajs)](https://nodejs.org/en/download)

Object-oriented HTTP framework for TypeScript, with controllers, decorators, DTOs, and multi-runtime support.

> **Experimental.** Version 0.3.1 updates package metadata and documentation. See the [changelog](./CHANGELOG.md) for migration notes.

## Installation

Install [Mostarda JS](https://www.npmjs.com/package/mostardajs) with Node.js 22+ and npm.

```bash
npm install mostardajs
```

Use ESM imports. If you installed the previous Git version, change the package prefix from `nova` to `mostardajs` and keep the same named imports and adapter paths. For TypeScript with the Node.js adapter, install `@types/node` as a dev dependency.

## Vision

Mostarda JS aims to provide a familiar, strongly typed, object-oriented developer experience for engineers coming from ecosystems such as .NET and Java, while keeping the framework core independent from the underlying JavaScript runtime.

For developers building their first back end, Mostarda JS is a way to be **organized from day one**: controllers and DTOs are how you structure an API, not a prerequisite you need to know beforehand. Tutorials in Portuguese start from zero and end with the API running on a public URL.

The API is intentionally controller-first. Register controller instances explicitly with the Router:

```ts
import {
  ApiController,
  Controller,
  Post,
  Router,
  registerControllers,
  type ApiResponse,
  type RequestContext,
} from "mostardajs";

type CreateUserRequest = { name: string };
type User = { id: number; name: string };

@ApiController("/users")
class UserController extends Controller {
  @Post()
  create(request: RequestContext<CreateUserRequest>): ApiResponse<User> {
    if (!request.body) {
      return this.notFound();
    }

    return this.created({ id: 1, name: request.body.name });
  }
}

const router = registerControllers(new Router(), new UserController());
```

Use standard TypeScript decorators (without `experimentalDecorators`). Controller instances are supplied at bootstrap; only decorated methods on the concrete prototype are registered.

Application code should not need to work directly with Node.js `IncomingMessage`, `ServerResponse`, Bun server primitives, request streams, or manual response serialization.

## Fluent bootstrap

Use Mostarda JS 0.3.0 or later for these examples. You can keep using the manual `Router` and `registerControllers` example above and the [adapter examples](#deploy) below.

Use an ESM project with TypeScript and `@types/node`. Keep the controller instances and their dependencies in the application module. Importing it opens no port and requires no Node HTTP adapter.

```ts
// src/app.ts
import { ApiController, Controller, Get, Mostarda } from "mostardajs";

@ApiController("/users")
class UserController extends Controller {
  constructor(private readonly names: string[]) {
    super();
  }

  @Get()
  list() {
    return this.ok(this.names);
  }
}

@ApiController("/products")
class ProductController extends Controller {
  @Get()
  list() {
    return this.ok(["Tea"]);
  }
}

export const app = Mostarda.create({ maxBodyBytes: 65536 }).addControllers([
  new UserController(["Ada"]),
  new ProductController(),
]);
```

Each `create()` owns a separate router and accepts the same options as `new Router()`. DTO binding, validation and context-only actions follow the same rules. Construct fresh controllers to isolate mutable state across apps.

Use `app.addController(instance)` for a single controller. Both registration methods return the same app. If registration throws (for example, on a duplicate route), no routes from that call become visible. Earlier routes and captured handlers remain usable. This guarantee covers routing only. Constructors and other application side effects are outside the transaction.

```ts
// src/direct.ts
import { app } from "./app.js";

const { handle } = app;
const response = await handle({
  method: "GET",
  path: "/users",
  headers: {},
  query: {},
});
console.log(response.statusCode, response.body); // 200 ["Ada"]
```

Only the Node entry point exports `serve`. It accepts any object with a standalone `handle: HttpHandler`. Startup errors such as `EADDRINUSE` reject the promise. Call `await server.close()` to release the port.

```ts
// src/server.ts
import { serve } from "mostardajs/node";
import { app } from "./app.js";

export const server = await serve(app, 3000);
```

For Lambda, export the handler from a separate entry point so requests never start a listener.

```ts
// src/lambda.ts
import { toLambdaHandler } from "mostardajs/lambda";
import { app } from "./app.js";

export const handler = toLambdaHandler(app.handle);
```

Compile with standard decorators and run the direct example or start Node. Visit `http://localhost:3000/products` for the product list. On Lambda, configure the compiled `lambda.handler` export relative to the deployment root.

```bash
npx tsc --strict --target es2022 --module nodenext --types node --outDir dist src/*.ts
node dist/direct.js
node dist/server.js
```

## Middleware and plugins

Use Mostarda JS 0.3.0 or later in an ESM project with TypeScript and `@types/node`. Save the following as `extensions.mts`. Both extensions are local to this example.

```ts
import { Mostarda, type Middleware, type Plugin } from "mostardajs";

const visits: Plugin = {
  setup({ route }) {
    let count = 0;
    route("GET", "/visits", () => ({
      statusCode: 200,
      body: { count: ++count },
    }));
  },
};

const guard: Middleware = (request, next) =>
  request.headers["x-access"] === "yes"
    ? next()
    : { statusCode: 403, body: "Blocked" };

const app = Mostarda.create();
const { handle } = app;
app
  .use(async (_, next) => {
    const response = await next();
    return {
      ...response,
      headers: {
        ...response.headers,
        "x-observed": String(response.statusCode),
      },
    };
  })
  .use(visits)
  .use(guard);

for (const access of ["no", "yes", "yes"]) {
  const result = await handle({
    method: "GET",
    path: "/visits",
    headers: { "x-access": access },
    query: {},
  });
  console.log(result.headers?.["x-observed"], result.body);
}
```

```bash
npx tsc --strict --target es2022 --module nodenext --types node extensions.mts
node extensions.mjs
```

```text
403 Blocked
200 {"count":1}
200 {"count":2}
```

The header is a control-flow example only. Clients can set it themselves. Use the same configured app with `serve(app, 3000)` or `toLambdaHandler(app.handle)`.

### Request order and failures

- `use` mutates the app and returns it. Each function registration adds a per-request middleware, even for repeated references. A callable with a `setup` property is ambiguous and rejected.
- Middleware enters in registration order with the raw `HttpRequest`, before matching. Calling `next()` starts the next layer immediately. At the end, the router matches, parses the body, binds and validates inputs, calls the action and serializes its result. Unmatched requests return 404 before parsing.
- Return or await the entire downstream chain through `next()`. Responses unwind in reverse order as wire-level `HttpResponse` objects. Use a string or `Uint8Array` for a middleware response body.
- To stop the request early, return a response without calling or scheduling `next()`. In async middleware, a detached callback can start the action before the framework observes that the middleware promise has settled. Returning a different response cannot cancel work already started.
- Each layer may call `next()` once per request. Repeated calls, including concurrent ones, and calls after the framework observes completion resolve to a safe 500 without another dispatch.
- Upstream middleware can inspect or replace 400, 404, 413, 422 and 500 responses. A throw or rejected middleware promise becomes a generic 500 at that layer. Upstream receives a response without the original exception. Throwing after an action completes cannot undo its side effects. Extensions are trusted application code and control any data they explicitly return.

### Plugin lifecycle

- A plugin is an object with synchronous `setup(context)`. Annotate it as `Plugin` so TypeScript infers the required `undefined` return. Prepare asynchronous dependencies before calling `use`. A returned promise is rejected as a configuration mistake synchronously, and its rejection is consumed. Setup exceptions propagate to the caller of `use`.
- `PluginContext` offers only `route(method, path, handler)` during setup. A handler receives the usual parsed `RequestContext` and returns an application response. All middleware wraps all routes, including routes from earlier plugins. Calling `use`, adding controllers or dispatching on the same app during setup throws.
- Routes are staged in a temporary router. If an error escapes `setup` or a staged route conflicts with an existing application route at publication time, the framework discards the entire batch. You can retry installation. Temporary storage scales with the batch size. External side effects remain the plugin's responsibility.
- If `setup` catches a duplicate route error within its own batch and returns normally, the framework publishes the accepted routes and marks the plugin as installed, provided they pass the application router's conflict check. Rethrow the error to abort installation.
- The same plugin object installs once per app. Distinct objects install independently and duplicate route patterns still fail. Put mutable per-app state inside `setup`, as in the counter above. State stored on a reused plugin object or in a shared closure is shared by the caller.
- Capturing `handle` or starting a listener does not close registration. The first dispatch closes `use` synchronously before middleware runs, so concurrent first requests see the same chain. All later `use` calls throw, including duplicates. Existing controller registration stays available after dispatch for Phase 7.1 compatibility. Prefer completing all setup before serving traffic.

## DTO binding and validation

An action without an input declaration keeps its existing `RequestContext<T>`, including headers and the parsed body. The generic alone performs no validation. Migrate one action at a time by passing a DTO class to the decorator and changing the method parameter to that class. TypeScript erases parameter types, so the decorator supplies the runtime reference. No transformer, metadata generator, validation dependency or CLI is required for basic usage.

| Declaration                                          | Input supplied to the action            |
| ---------------------------------------------------- | --------------------------------------- |
| `@Get()` or `@Post("/path")`                         | Existing request context                |
| Direct DTO or schema on GET, HEAD, DELETE or OPTIONS | Query input, passed directly            |
| Direct DTO or schema on POST, PUT or PATCH           | Body input, passed directly             |
| `@Get("/{id}", { params: UserParams })`              | `{ params }`, even with one key         |
| `@Post({ query: OptionsDto })`                       | `{ query }` instead of the default body |
| `@Post({ body: CreateUser, query: OptionsDto })`     | `{ body, query }` in one argument       |

Use a map for multiple sources. Only declared sources are bound. Adding a query string to a direct POST never changes its signature or overwrites body data. Adding a key to a map preserves access to existing keys. OPTIONS defaults to query so a body is optional at the transport level.

### Runnable example

In an ESM application with `mostardajs` installed, run `npm install zod@4` and `npm install -D typescript @types/node`. Save this as `demo.mts`. Zod is just the example validator. Any compatible [Standard Schema v1](https://standardschema.dev/) implementation can supply validation and transforms.

```ts
import { z } from "zod";
import {
  ApiController,
  Controller,
  Post,
  Router,
  Validate,
  defineRequest,
  registerControllers,
  type Input,
} from "mostardajs";

class CreateUser {
  @Validate(z.string().trim().min(1)) name!: string;
  @Validate(z.string().optional()) nickname?: string;
}

const preview = defineRequest({
  body: z.object({ name: z.string().transform(async (s) => s.trim()) }),
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).default(1),
  }),
});

@ApiController("/users")
class Users extends Controller {
  @Post(CreateUser)
  create(payload: CreateUser) {
    return this.created({ name: payload.name });
  }

  @Post("/preview", preview)
  previewUser({ body, query }: Input<typeof preview>) {
    const page: number = query.page;
    return this.ok({ name: body.name, page });
  }
}

const router = registerControllers(new Router(), new Users());
for (const path of ["/users", "/users/preview"]) {
  const result = await router.handle({
    method: "POST",
    path,
    headers: { "content-type": "application/json" },
    query: { page: "2" },
    body: new TextEncoder().encode(JSON.stringify({ name: " Ana " })),
  });
  console.log(result.statusCode, result.body);
}
```

```bash
npx tsc --strict --exactOptionalPropertyTypes --target es2022 --module nodenext --types node demo.mts
node demo.mjs
```

Expected output:

```text
201 {"name":"Ana"}
200 {"name":"Ana","page":2}
```

### Input rules and limits

- Use dedicated request classes, separate from ORM entities, with a zero-argument constructor and public data fields. Each request gets a fresh instance. Only properties decorated with `@Validate` accept input. For example, an undecorated `isAdmin = false` keeps its initial value when omitted. Supplying `isAdmin` rejects the request with 422 before the action runs, just like any other unknown key. Missing class bodies and non-object inputs also fail validation.
- Inherited validated fields keep their schemas. Redeclaring a field with one `@Validate` replaces the inherited schema. Stacking two validators on one declaration fails registration.
- Registration constructs one temporary subclass per distinct DTO per `registerControllers` call, so constructors must be side-effect free. Standard class field definitions (ES2022 or `useDefineForClassFields: true`) replace a temporary accessor when a subclass redeclares a field. An undecorated replacement fails registration even with the same initial value. Type-only refinements such as `declare` leave no runtime trace. Constructor assignments are ordinary writes and cannot identify a field redeclaration.
- A missing decorated property passes its class default or `undefined` to its schema. If the schema returns `undefined` for an omitted field, the bound DTO omits the key. Class and schema defaults remain available. An explicit `null` goes through the schema like any supplied value. Use a complete schema for nested validation or custom unknown-key policies. A whole-body schema receives the parsed body, including `undefined` when absent. It can be passed directly as `@Post(schema)` or as `{ body: schema }`.
- Path and query values stay strings. Repeated query keys arrive as arrays. Use a schema to validate the wire format before conversion, as with `page` above. A scalar string schema rejects repeated values. No global boolean or numeric coercion is applied.
- `defineRequest` freezes a shallow copy of the source map. `Input<typeof preview>` infers validated outputs, including asynchronous transforms. Decorators accept ordinary methods consuming that shape. TypeScript does not infer the method parameter annotation from a decorator.
- The router exposes resolved sources and the direct source (if any) via `router.match(method, path)?.route.binding`. Use `getValidationSchemas(dtoInstance)` to inspect a snapshot of registered field schemas. Metadata is collected by standard field initializers.

### Validation failures

Parsing runs first. Malformed JSON returns 400 and oversized input returns 413. A schema rejection or invalid DTO returns 422 before the controller runs. Unexpected exceptions, including a throwing validator, follow the existing generic 500 path.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "issues": [
      { "source": "body", "path": ["name"], "message": "Invalid value." }
    ]
  }
}
```

Each rejected field reports its declared name. A rejected source, unknown key or complete schema reports an empty path. The framework deliberately omits validator messages, nested paths and raw values because they may contain sensitive input. This trades nested diagnostics for a predictable public error shape.

## Design principles

- **Object-oriented developer experience.** Controllers, DTOs, and application-facing APIs should feel natural to developers used to class-oriented back-end frameworks.
- **Runtime-neutral core.** The core must not depend on `node:http`, `Bun.serve()`, or other runtime-specific HTTP APIs.
- **Multi-runtime adapters.** Node.js and Bun are first-class runtime targets through dedicated adapters.
- **Convention over configuration.** Mostarda JS should provide a clear and predictable default way to build applications without preventing well-defined extension points.
- **Composition first for extensibility.** Middleware, hooks, adapters, and similar extension mechanisms should favor composition. Inheritance is reserved for small, intentional abstractions such as a base `Controller`.
- **Strong contracts.** Routing, request binding, validation, serialization, and OpenAPI should eventually derive from shared application metadata instead of duplicating configuration.
- **Small core.** Features should be added only when they belong to the framework's core responsibilities.

## Intended architecture

```text
Application code

Controllers
DTOs
Services
Repositories
     |
     v
Mostarda JS core

Application
Routing
Decorators
Request binding
Validation
Serialization
     |
     v
HTTP adapter
   /     |      \
  /      |       \
Node.js  Bun      AWS Lambda
node:http Bun.serve() Function URL event
```

Runtime-specific APIs must remain behind adapters so that controllers and the framework core do not depend on a particular runtime.

## Runtime targets

Available adapters:

- Node.js 22 and newer through `mostardajs/node`
- AWS Lambda (Function URLs and API Gateway HTTP APIs, payload v2) through `mostardajs/lambda`

The `mostardajs/bun` entry point is reserved. The native Bun adapter is still planned.

## Project structure

```text
src/
├── core/
│   ├── application/
│   ├── controller/
│   └── index.ts
├── routing/
├── decorators/
├── adapters/
│   ├── node/
│   ├── bun/
│   └── lambda/
└── index.ts
```

Mostarda JS currently uses a single package. Internal boundaries are being designed so that components can be extracted into independent packages later if there is a concrete need.

## Development

Requirements:

- Node.js 22+
- npm

Install dependencies:

```bash
npm install
```

Type-check the project:

```bash
npm run typecheck
```

Build declarations and JavaScript output:

```bash
npm run build
```

## Deploy

Mostarda Cloud is the planned deployment platform for the tutorials. You can also run the router directly with Node.js or AWS Lambda.

Save this as `app.mjs` and run `node app.mjs`. Visit `http://localhost:3000/`.

```js
import { Application, Router } from "mostardajs";
import { NodeHttpAdapter } from "mostardajs/node";

const router = new Router();
router.get("/", () => ({ statusCode: 200, body: "Olá, mundo!" }));

await new Application(new NodeHttpAdapter(), router.handle).listen(3000);
```

For a Lambda Function URL or API Gateway HTTP API (payload v2), use a separate entry point without starting a server.

```js
import { Router } from "mostardajs";
import { toLambdaHandler } from "mostardajs/lambda";

const router = new Router();
router.get("/", () => ({ statusCode: 200, body: "Olá, mundo!" }));

export const handler = toLambdaHandler(router.handle);
```

`mostardajs/lambda` also exposes `LambdaHttpAdapter`, an `HttpAdapter` that plugs into `Application` like the other runtimes, plus `fromLambdaEvent` and `toLambdaResult` for custom integrations.

## Roadmap

See [ROADMAP.md](./ROADMAP.md) for the planned implementation phases.

## Contributing

Mostarda JS is still in its early design stage. Contributions, architectural discussion, bug reports, and feature proposals are welcome.

See [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## License

Mostarda JS is licensed under the [MIT License](./LICENSE).
