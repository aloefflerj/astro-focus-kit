import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import { NewsKeeper } from './newsKeeper';
import { SOURCES } from './newsSources';

/** There is only one, for everyone. It knows nothing about who asks. */
export class NewsDesk extends DurableObject<Env> {
  private readonly keeper: NewsKeeper;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.keeper = new NewsKeeper(ctx.storage, SOURCES);
  }

  latest() {
    return this.keeper.latest();
  }
}
