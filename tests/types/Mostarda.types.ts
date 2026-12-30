import { Controller, Mostarda, type HttpHandler } from "../../src/index.js";

class Users extends Controller {}
const users = new Users();
const app = Mostarda.create({ maxBodyBytes: 256 })
  .addController(users)
  .addControllers([users] as const);
const handle: HttpHandler = app.handle;

// @ts-expect-error Register instances, not classes.
app.addController(Users);
// @ts-expect-error Every item must be a controller.
app.addControllers([users, {}]);
// @ts-expect-error Batch registration takes a list.
app.addControllers(users);
// @ts-expect-error The router limit is numeric.
Mostarda.create({ maxBodyBytes: "256" });
// @ts-expect-error The handler is read-only.
app.handle = handle;
