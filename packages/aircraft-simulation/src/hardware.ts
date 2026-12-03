export type AircraftHardwareCommand = 'suspend' | 'resume' | 'emergency-stop';

export interface AircraftActuator {
  command(command: AircraftHardwareCommand): void;
}

export class SimulatedActuator implements AircraftActuator {
  suspended = false;
  emergencyLatched = false;

  constructor(private readonly record: (command: AircraftHardwareCommand) => void) {}

  command(command: AircraftHardwareCommand): void {
    if (command === 'resume' && this.emergencyLatched) return;
    if (command === 'emergency-stop') this.emergencyLatched = true;
    this.suspended = command !== 'resume';
    this.record(command);
  }
}
