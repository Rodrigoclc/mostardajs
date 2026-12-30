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
- Bun adapter built on `Bun.serve()`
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

Phase 6 keeps `RequestContext<T>` in action signatures. Direct DTO parameters and runtime validation are deferred to Phase 7.

## Phase 7 — DTO binding and validation

[Issue #21](https://github.com/Rodrigoclc/mostardajs/issues/21) extends Phase 6 while preserving context-only actions.

- Bind direct DTOs by HTTP method or declare named sources with `defineRequest`.
- Use runtime class references, standard decorators and external Standard Schema validators. No compiler plugin is required.
- Delegate conversion and defaults to schemas and report safe validation issues.
- Share resolved source and field metadata with documentation tooling.

See [DTO binding and validation](./README.md#dto-binding-and-validation) for examples, error handling and limitations.

## Phase 8 — OpenAPI

Generate API documentation from the same application metadata used by routing and validation.

Expected capabilities:

- OpenAPI document generation
- Request schemas
- Response schemas
- Route and status metadata
- Documentation endpoint
- Swagger-compatible UI integration

## Versioning

Mostarda JS follows [Semantic Versioning](https://semver.org/).

During the `0.x` series, the framework is considered experimental and public APIs may evolve quickly. Breaking changes must still be documented clearly.
