import { DurableObject } from 'cloudflare:workers';
import type { Device, ReminderSettings } from '@afk/shared/notifications';
import { CalendarKeeper } from './calendar';
import type { Env } from './env';
import { Reminders } from './reminders';

/** Everything the server keeps about one person, apart from everyone else. */
export class Person extends DurableObject<Env> {
  private readonly calendar: CalendarKeeper;
  private readonly reminders: Reminders;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.calendar = new CalendarKeeper(ctx.storage, env);
    this.reminders = new Reminders(ctx.storage, env, (from, to) =>
      this.calendar.events(from, to)
    );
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

  notificationStatus() {
    return this.reminders.status();
  }
  turnOnNotifications(
    uid: string,
    device: Device,
    refreshToken: string,
    timeZone: string
  ) {
    return this.reminders.turnOn(uid, device, refreshToken, timeZone);
  }
  turnOffNotifications(endpoint: string) {
    return this.reminders.turnOff(endpoint);
  }
  changeNotifications(settings: ReminderSettings) {
    return this.reminders.change(settings);
  }
  refreshNotifications() {
    return this.reminders.refresh();
  }
  testNotifications() {
    return this.reminders.test();
  }
  alarm() {
    return this.reminders.wake();
  }
}
