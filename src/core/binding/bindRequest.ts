import type { RequestContext } from "../request/index.js";
import type { RequestMap, RequestSource } from "./contracts.js";
import { bindSource, type ValidationIssue } from "./validation.js";

export interface RequestBinding {
  readonly sources: RequestMap;
  readonly direct: RequestSource | undefined;
}

export async function bindRequest(
  binding: RequestBinding,
  request: RequestContext,
) {
  const issues: ValidationIssue[] = [];
  const values: Partial<Record<RequestSource, unknown>> = {};
  for (const source of ["params", "query", "body"] as const) {
    const contract = binding.sources[source];
    if (contract) {
      values[source] = await bindSource(
        contract,
        source,
        request[source],
        issues,
      );
    }
  }
  return { issues, input: binding.direct ? values[binding.direct] : values };
}
