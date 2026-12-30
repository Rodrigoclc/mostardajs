import {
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

import { Validate } from "../../src/index.js";
class Pagination {
  @Validate(page) page!: number;
  // @ts-expect-error A numeric schema cannot populate a string.
  @Validate(page) bad!: string;
}
