import {
  MAX_CALENDARS,
  type CalendarEvents,
  type CalendarStatus,
} from '@afk/shared/calendar';
import type { GoogleEnv } from './env';
import {
  AccessEndedError,
  connectUrl,
  isAvailable,
  listCalendars,
  listEvents,
  MissingScopeError,
  renew,
  revoke,
  secretOf,
  tradeCode,
  type Access,
} from './google';
import { seal, unseal, type Sealed } from './seal';

/** The part of a Durable Object's storage that this uses. */
export interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
}

interface Connection {
  refreshToken: Sealed;
  shown: { id: string; color: string }[];
}

const KEY = 'calendar';
const ENDED = 'calendar ended';
const COLOR = '#7986cb';

export type ConnectResult = 'connected' | 'missing-scope' | 'expired';

/** The connection of one person with Google Calendar. */
export class CalendarKeeper {
  /** Only in memory: it lasts an hour. */
  private access: Access | null = null;

  constructor(
    private readonly storage: Storage,
    private readonly env: GoogleEnv
  ) {}

  private async forget(ended: boolean): Promise<void> {
    this.access = null;
    await this.storage.delete(KEY);
    if (ended) await this.storage.put(ENDED, true);
    else await this.storage.delete(ENDED);
  }

  /** Null when nothing is connected, also when Google has just said so. */
  private async using<T>(
    work: (access: Access, connection: Connection) => Promise<T>
  ): Promise<T | null> {
    if (!isAvailable(this.env)) return null;
    const connection = await this.storage.get<Connection>(KEY);
    if (!connection) return null;
    const token = await unseal(secretOf(this.env)!, connection.refreshToken);
    try {
      if (token === null) throw new AccessEndedError();
      if (!this.access || this.access.until < Date.now())
        this.access = await renew(this.env, token);
      try {
        return await work(this.access, connection);
      } catch (error) {
        // The short access can end early. A new one says if it was all of it.
        if (!(error instanceof AccessEndedError)) throw error;
        this.access = await renew(this.env, token);
        return await work(this.access, connection);
      }
    } catch (error) {
      if (!(error instanceof AccessEndedError)) throw error;
      await this.forget(true);
      return null;
    }
  }

  async status(): Promise<CalendarStatus> {
    const available = isAvailable(this.env);
    const calendars = await this.using(async (access, { shown }) => {
      const ids = new Set(shown.map(({ id }) => id));
      return (await listCalendars(this.env, access)).map((one) => ({
        id: one.id,
        name: one.summaryOverride ?? one.summary,
        color: one.backgroundColor ?? COLOR,
        shown: ids.has(one.id),
      }));
    });
    return {
      available,
      connected: calendars !== null,
      ended: calendars === null && !!(await this.storage.get(ENDED)),
      connectUrl: available ? connectUrl(this.env) : '',
      calendars: calendars ?? [],
    };
  }

  async connect(code: string): Promise<ConnectResult> {
    try {
      const { refreshToken, access } = await tradeCode(this.env, code);
      const calendars = await listCalendars(this.env, access);
      const connection: Connection = {
        refreshToken: await seal(secretOf(this.env)!, refreshToken),
        // The same ones that Google Calendar shows
        shown: calendars
          .filter(({ selected, primary }) => selected || primary)
          .slice(0, MAX_CALENDARS)
          .map(({ id, backgroundColor }) => ({
            id,
            color: backgroundColor ?? COLOR,
          })),
      };
      await this.storage.put(KEY, connection);
      await this.storage.delete(ENDED);
      this.access = access;
      return 'connected';
    } catch (error) {
      if (error instanceof MissingScopeError) return 'missing-scope';
      if (error instanceof AccessEndedError) return 'expired';
      throw error;
    }
  }

  async show(ids: string[]): Promise<void> {
    await this.using(async (access, connection) => {
      const shown = (await listCalendars(this.env, access))
        .filter(({ id }) => ids.includes(id))
        .slice(0, MAX_CALENDARS)
        .map(({ id, backgroundColor }) => ({
          id,
          color: backgroundColor ?? COLOR,
        }));
      await this.storage.put<Connection>(KEY, { ...connection, shown });
    });
  }

  async events(from: number, to: number): Promise<CalendarEvents> {
    return this.using(async (access, { shown }) => {
      const lists = await Promise.all(
        shown.map(({ id, color }) =>
          listEvents(this.env, access, id, color, from, to)
        )
      );
      return [...new Map(lists.flat().map((one) => [one.id, one])).values()];
    });
  }

  async disconnect(): Promise<void> {
    const connection = await this.storage.get<Connection>(KEY);
    const token =
      connection && isAvailable(this.env)
        ? await unseal(secretOf(this.env)!, connection.refreshToken)
        : null;
    // Forgotten here even if Google can't be reached
    await this.forget(false);
    if (token) await revoke(this.env, token);
  }
}
