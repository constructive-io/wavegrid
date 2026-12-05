export interface JetstreamStatus {
  on: boolean;
  watts?: number;
  volts?: number;
  amps?: number;
  kWh?: number;
}

export interface JetstreamTransport {
  read(): Promise<JetstreamStatus>;
  set(on: boolean): Promise<JetstreamStatus>;
  toggle?(): Promise<JetstreamStatus>;
}

export class JetstreamPlug {
  constructor(private readonly transport: JetstreamTransport) {}

  getStatus(): Promise<JetstreamStatus> {
    return this.transport.read();
  }

  set(on: boolean): Promise<JetstreamStatus> {
    return this.transport.set(on);
  }

  async toggle(): Promise<JetstreamStatus> {
    if (this.transport.toggle) return this.transport.toggle();
    return this.set(!(await this.getStatus()).on);
  }
}

export function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function meterFields(value: Record<string, unknown>) {
  return { watts: finite(value.watts), volts: finite(value.volts), amps: finite(value.amps), kWh: finite(value.kWh) };
}
