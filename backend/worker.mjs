import { DurableObject } from "cloudflare:workers";
import { init } from "./store.mjs";
import { serve } from "./api.mjs";
export class Registry extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = (q, ...args) => ctx.storage.sql.exec(q, ...args).toArray();
    init(this.sql);
  }
  fetch(request) {
    return serve(request, this.env, this.sql, (fn) =>
      this.ctx.storage.transactionSync(fn),
    );
  }
}
export default {
  fetch(request, env) {
    return env.STORE.getByName("foundry").fetch(request);
  },
};
