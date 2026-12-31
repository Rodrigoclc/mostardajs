import {
  Mostarda,
  type HttpHandler,
  type Middleware,
  type Plugin,
  type PluginContext,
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

const health: Plugin = {
  setup({ route }) {
    route("GET", "/health", () => ({ statusCode: 204 }));
  },
};
const chained: HttpHandler = app
  .use(health)
  .use(pass)
  .use({
    setup(context: PluginContext) {
      context.route("GET", "/users/{id}", async (req) => ({
        statusCode: 200,
        body: { id: req.params.id },
      }));
      // @ts-expect-error No direct router access.
      context.router.get("/", pass);
      // @ts-expect-error Only supported HTTP methods may be registered.
      context.route("INVALID", "/", () => ({ statusCode: 204 }));
    },
  }).handle;
// @ts-expect-error Setup must be synchronous.
app.use({ async setup() {} });
app.use({
  // @ts-expect-error Setup cannot return an HTTP response.
  setup() {
    return { statusCode: 200 };
  },
});
// @ts-expect-error Setup must be a function.
app.use({ setup: true });

const hybrid = Object.assign(pass, { setup: () => undefined });
// @ts-expect-error A callable object with setup is ambiguous at runtime.
app.use(hybrid);
