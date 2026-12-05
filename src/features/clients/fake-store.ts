import type { LoginChange, LoginStore, NewLogin } from "./store";

// In-memory LoginStore for tests.

type Row = NewLogin & {
  id: string;
  must_change_passcode: boolean;
  failed_attempts: number;
  locked_until: string | null;
  disabled_at: string | null;
};

export function login(change: Partial<Row> = {}): Row {
  return {
    id: "u1",
    client_id: "c1",
    username: "sam",
    display_name: "Sam",
    email: null,
    passcode_hash: "",
    must_change_passcode: true,
    failed_attempts: 0,
    locked_until: null,
    disabled_at: null,
    ...change,
  };
}

export function fakeLoginStore(clients: string[], options: { archived?: string[] } = {}, ...existing: Row[]) {
  const logins: Row[] = [...existing];
  const sessions: { userId: string; revoked: boolean }[] = [];

  const store = {
    logins,
    sessions,
    async findClient(clientId: string) {
      return clients.includes(clientId) ? { archived: options.archived?.includes(clientId) ?? false } : null;
    },
    async countLogins(clientId: string) {
      return logins.filter((l) => l.client_id === clientId).length;
    },
    async insertLogin(added: NewLogin) {
      if (logins.some((l) => l.username === added.username)) return "taken" as const;
      logins.push(login({ ...added, id: `u${logins.length + 1}` }));
      return "ok" as const;
    },
    async hasLogin(clientId: string, userId: string) {
      return logins.some((l) => l.id === userId && l.client_id === clientId);
    },
    async updateLogin(userId: string, change: LoginChange) {
      Object.assign(logins.find((l) => l.id === userId)!, change);
    },
    async revokeSessions(userId: string) {
      for (const s of sessions) if (s.userId === userId) s.revoked = true;
    },
  } satisfies LoginStore & Record<string, unknown>;

  return store;
}
