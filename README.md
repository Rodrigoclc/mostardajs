# Mostarda JS

Object-oriented HTTP framework for TypeScript, with controllers, decorators, DTOs, and multi-runtime support.

> **Experimental.** Controllers and HTTP decorators are available on `main`. The npm release `0.1.0` does not include the decorators used below. Automatic DTO binding and validation remain planned.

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

Use standard TypeScript decorators (without `experimentalDecorators`). Controller instances are supplied at bootstrap; inherited methods, automatic discovery, DI containers and DTO validation are not supported by this phase.

Application code should not need to work directly with Node.js `IncomingMessage`, `ServerResponse`, Bun server primitives, request streams, or manual response serialization.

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

Nos Paga is the planned deployment platform for the tutorials. You can also run the router directly with Node.js or AWS Lambda.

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
