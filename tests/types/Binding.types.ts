import {
  Controller,
  Post,
  Get,
  Validate,
  type RequestContext,
  defineRequest,
  type Input,
  type ValidationSchema,
} from "../../src/index.js";

class Body {
  name!: string;
}
declare const page: ValidationSchema<number>;
const contract = defineRequest({ body: Body, query: page });
const bound: Input<typeof contract> = { body: new Body(), query: 1 };
const dto: Input<typeof Body> = bound.body;
const transformed: number = bound.query;
// @ts-expect-error The handler sees the schema output, not the wire input.
const raw: string = bound.query;
// @ts-expect-error A single source remains named.
const flat: Input<{ body: typeof Body }> = new Body();
// @ts-expect-error Unknown sources cannot be bound.
defineRequest({ body: Body, other: Body });
// @ts-expect-error At least one source must be declared.
defineRequest({});

class Pagination {
  @Validate(page) page!: number;
  // @ts-expect-error A numeric schema cannot populate a string.
  @Validate(page) bad!: string;
}

class Actions extends Controller {
  @Post(Body) direct(input: Body) {
    return this.ok(input.name);
  }
  @Post(contract) mapped(input: Input<typeof contract>) {
    return this.ok(input.query);
  }
  @Post(page) whole(input: number) {
    return this.ok(input);
  }
  @Get() old(input: RequestContext<Body>) {
    return this.ok(input.body);
  }
  // @ts-expect-error A direct DTO is not wrapped.
  @Post(Body) wrapped(input: { body: Body }) {
    return this.ok(input);
  }
  // @ts-expect-error A one-source map is not flattened.
  @Post({ body: Body }) flat(input: Body) {
    return this.ok(input);
  }
  // @ts-expect-error Invalid source.
  @Post({ body: Body, extra: Body }) extra(input: unknown) {
    return this.ok(input);
  }
  // @ts-expect-error Schema transforms to number.
  @Post(page) wrong(input: string) {
    return this.ok(input);
  }
}

// Standard Schema permits an explicitly undefined types descriptor even
// under exactOptionalPropertyTypes. The handler consumes the output.
declare const external: {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly types?: { input: string; output: number } | undefined;
    validate(
      value: unknown,
    ): Promise<
      | { value: number; issues?: undefined }
      | { issues: readonly { message: string }[] }
    >;
  };
};
const mapped = defineRequest({ body: external });
declare const payload: Input<typeof mapped>;
const value: number = payload.body;
// @ts-expect-error Transformed input must not leak through as string or any.
const incorrect: string = payload.body;
