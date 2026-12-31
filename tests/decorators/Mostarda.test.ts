import assert from "node:assert/strict";
import test from "node:test";
import {
  ApiController,
  Controller,
  Get,
  Mostarda,
  Post,
  type HttpResponse,
  type RequestContext,
} from "mostardajs";

@ApiController("/users")
class Users extends Controller {
  private calls = 0;
  constructor(private readonly store: Map<string, string>) {
    super();
  }

  @Get("/{id}")
  find(request: RequestContext) {
    return this.ok({
      name: this.store.get(request.params.id!),
      calls: ++this.calls,
    });
  }
}

@ApiController("/health")
class Health extends Controller {
  @Get()
  check() {
    return this.noContent();
  }
}

const get = (path: string) => ({ path, method: "GET", headers: {}, query: {} });

test("a detached handler sees registrations, injected dependencies and per-app state", async () => {
  const store = new Map([["1", "Ada"]]);
  const app = Mostarda.create();
  const { handle } = app;
  const other = Mostarda.create();
  assert.equal(app.addController(new Users(store)), app);
  assert.equal(app.addControllers([new Health()]), app);
  assert.equal((await handle(get("/health"))).statusCode, 204);
  assert.equal((await other.handle(get("/health"))).statusCode, 404);
  assert.equal(
    (await handle(get("/users/1"))).body,
    '{"name":"Ada","calls":1}',
  );
  store.set("1", "Grace");
  assert.equal(
    (await handle(get("/users/1"))).body,
    '{"name":"Grace","calls":2}',
  );
  assert.equal((await other.handle(get("/users/1"))).statusCode, 404);
});

test("failed batches leave existing routes and the captured handler intact", async () => {
  class MissingPrefix extends Controller {}
  const users = new Users(new Map());
  const app = Mostarda.create().addController(users);
  const { handle } = app;
  for (const [last, error] of [
    [new MissingPrefix(), /@ApiController/],
    [users, /Duplicate route/],
    [new Health(), /Duplicate route/],
  ] as const) {
    assert.throws(() => app.addControllers([new Health(), last]), error);
    assert.equal((await handle(get("/health"))).statusCode, 404);
    assert.equal((await handle(get("/users/1"))).statusCode, 200);
  }
  app.addController(new Health());
  assert.equal((await handle(get("/health"))).statusCode, 204);
});

test("a DTO registration probe cannot observe a partially registered batch", async () => {
  const app = Mostarda.create();
  let observed: HttpResponse | Promise<HttpResponse> | undefined;
  class ProbeDto {
    constructor() {
      observed = app.handle(get("/health"));
      throw new Error("invalid DTO");
    }
  }
  @ApiController("/probe")
  class Probe extends Controller {
    @Post(ProbeDto)
    create(_dto: ProbeDto) {
      return this.noContent();
    }
  }
  assert.throws(
    () => app.addControllers([new Health(), new Probe()]),
    /invalid DTO/,
  );
  assert.equal((await observed)?.statusCode, 404);
});

test("middleware wraps async actions once and unwinds after serialization", async () => {
  const trace: string[] = [];
  @ApiController("/trace")
  class Trace extends Controller {
    @Get()
    async run() {
      trace.push("action");
      await Promise.resolve();
      trace.push("awaited");
      return this.ok({ done: true });
    }
  }
  const app = Mostarda.create()
    .addController(new Trace())
    .use(async (request, next) => {
      trace.push("outer");
      if (request.query.stop) return { statusCode: 403 };
      const response = await next();
      trace.push("outer return");
      return response;
    })
    .use(async (_, next) => {
      trace.push("inner");
      const response = await next();
      trace.push(
        "inner return",
        String(response.body),
        String((await next()).statusCode),
      );
      return response;
    });
  assert.equal((await app.handle(get("/trace"))).statusCode, 200);
  assert.deepEqual(trace, [
    "outer",
    "inner",
    "action",
    "awaited",
    "inner return",
    '{"done":true}',
    "500",
    "outer return",
  ]);
  trace.length = 0;
  assert.equal(
    (await app.handle({ ...get("/trace"), query: { stop: "yes" } })).statusCode,
    403,
  );
  assert.deepEqual(trace, ["outer"]);
});

test("closing use preserves late atomic controller registration through the captured handler", async () => {
  const app = Mostarda.create().use((_, next) => next());
  const { handle } = app;
  assert.equal((await handle(get("/health"))).statusCode, 404);
  assert.throws(
    () => app.addControllers([new Health(), new Health()]),
    /Duplicate route/,
  );
  assert.equal((await handle(get("/health"))).statusCode, 404);
  app.addController(new Health());
  assert.equal((await handle(get("/health"))).statusCode, 204);
});
