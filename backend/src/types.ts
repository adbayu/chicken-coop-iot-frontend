import type { Db } from './db.js';

export type Role = 'admin' | 'pengguna';

export interface UserRow {
  id: string; name: string; email: string; phone: string; password_hash: string; role: Role;
  active: number; created_at: number; last_active_at: number | null;
}
export interface CoopRow { id: string; name: string; location: string; flock_count: number; status: string; created_at: number }
export interface DeviceRow {
  id: string; coop_id: string; name: string; type: string; api_key_hash: string | null; firmware: string | null;
  rssi: number | null; last_seen_at: number | null; created_at: number;
}
export interface TelemetryRow { recorded_at: number; temperature_c: number | null; humidity_pct: number | null }
export interface CommandRow {
  id: number; coop_id: string; actuator: string; payload: string; status: string;
  created_at: number; sent_at: number | null; done_at: number | null; error: string | null;
}
export interface ActuatorRow { actuator: string; is_on: number; params: string; reported_at: number }
export interface AuditRow {
  id: number; actor_id: string | null; actor_name: string | null; action: string; target_type: string;
  target_id: string | null; detail: string; created_at: number;
}

export interface IdParams { id: string }

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
    secureCookies: boolean;
    keepDbOpen?: boolean;
    loginFails: Map<string, { count: number; until: number }>;
  }
  interface FastifyRequest {
    // diisi preHandler requireUser / requireDevice sebelum handler berjalan
    user: { id: string; role: Role };
    sessionId?: string;
    device: DeviceRow;
  }
}
