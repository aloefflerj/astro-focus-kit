import { DurableObject } from 'cloudflare:workers';
import { CalendarKeeper } from './calendar';
import type { Env } from './env';

/** Everything the server keeps about one person, apart from everyone else. */
export class Person extends DurableObject<Env> {
  private readonly calendar: CalendarKeeper;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.calendar = new CalendarKeeper(ctx.storage, env);
  }

  calendarStatus() {
    return this.calendar.status();
  }
  connectCalendar(code: string) {
    return this.calendar.connect(code);
  }
  showCalendars(ids: string[]) {
    return this.calendar.show(ids);
  }
  calendarEvents(from: number, to: number) {
    return this.calendar.events(from, to);
  }
  disconnectCalendar() {
    return this.calendar.disconnect();
  }
}
