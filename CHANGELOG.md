# Changelog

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
