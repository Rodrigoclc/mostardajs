import {
  Mostarda,
  type HttpHandler,
  type Middleware,
} from "../../src/index.js";

const pass: Middleware = (_request, next) => next();
const app = Mostarda.create()
  .use(pass)
  .use(async (request, next) => {
    if (request.path === "/blocked") return { statusCode: 403 };
    const response = await next();
    return { ...response, headers: { ...response.headers, via: "test" } };
  });
const handle: HttpHandler = app.handle;

// @ts-expect-error Middleware returns an HTTP response.
app.use(() => {});
// @ts-expect-error A raw HTTP response cannot contain an unserialized object.
app.use(() => ({ statusCode: 200, body: { data: true } }));
// @ts-expect-error next takes no arguments.
app.use((request, next) => next(request));
// @ts-expect-error Unsupported extension shape.
app.use({ handle });
