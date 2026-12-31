import type { RequestHandler } from "../../src/core/request/RequestHandler.js";
import { Router } from "../../src/routing/Router.js";

type CreateUserBody = {
  name: string;
};

type UserResponse = {
  id: number;
  name: string;
};

const handler: RequestHandler<CreateUserBody, UserResponse> = (request) => {
  if (!request.body) {
    throw new Error("Expected a request body.");
  }

  return {
    statusCode: 201,
    body: {
      id: 1,
      name: request.body.name,
    },
  };
};

const router = new Router();

router.register("POST", "/register", handler);
router.get("/get", handler);
router.post("/post", handler);
router.put("/put", handler);
router.patch("/patch", handler);
router.delete("/delete", handler);
router.head("/head", handler);
router.options("/options", handler);

// Consumers can still enumerate and interpolate the public keys from 0.2.0.
const labels: Record<keyof Router, string> = {
  handle: "handle",
  register: "register",
  match: "match",
  get: "GET",
  post: "POST",
  put: "PUT",
  patch: "PATCH",
  delete: "DELETE",
  head: "HEAD",
  options: "OPTIONS",
};

function describe(key: keyof Router) {
  return `${key} (${labels[key]})`;
}

// @ts-expect-error Batch registration is internal to the fluent bootstrap.
import { registerBatch } from "../../src/index.js";

class ExistingRouter extends Router {
  private assertAvailable() {
    return true;
  }
}
