import type { BrainExtensionRegistration } from '@wavegrid/extensions';
import type { ShellyConfig } from '@wavegrid/layout';

import { type ShellyAction, ShellyPlugManager, type ShellyPlugStatus } from './manager.js';
import { receiverShellyExecutor } from './receiver-executor.js';
import { parseShellySequence, type ShellyRun, ShellySequenceController } from './sequence.js';

export interface ShellyStatusMessage {
  type: 'shelly_status';
  plugs: ShellyPlugStatus[];
  running: ShellyRun | null;
}

interface ShellySecretStore {
  getShellyPassword(project: string, plugId: string): string | undefined;
}

export function shellyExtension<Store extends ShellySecretStore>(config: ShellyConfig): BrainExtensionRegistration<Store> {
  const { plugs, via, receiverId } = config;
  return {
    enabled: plugs.some(plug => plug.enabled),
    extension: {
      id: 'shelly',
      setup(ctx) {
        const project = via === 'receiver' ? null : ctx.getProject();
        const remote = via === 'receiver' ?
          receiverShellyExecutor(receiverId, (id, packet) => ctx.sendToReceiver?.(id, packet) ?? false) : undefined;
        const message = (): ShellyStatusMessage => ({ type: 'shelly_status', plugs: manager.snapshot(), running: sequences.running });
        const publish = () => ctx.publish('operator', { ...message() });
        const manager = new ShellyPlugManager(plugs, {
          execute: remote?.execute,
          readPassword: id => project?.store.getShellyPassword(project.project, id),
          onChange: publish
        });
        const sequences = new ShellySequenceController(plugs, manager, publish);
        return {
          start: () => manager.start(),
          stop() {
            sequences.stop();
            manager.stop();
            remote?.stop();
          },
          onConnect: ({ principal }) => principal ? [{ ...message() }] : [],
          onReceiverMessage(packet, connection) {
            remote?.receive(packet, connection.receiverDeviceId);
            return undefined;
          },
          onOperatorMessage(packet, connection) {
            if (packet.type !== 'shelly_control') return false;
            if (!connection?.principal) return true;
            if (packet.action === 'stopAll') {
              void sequences.stopAll();
              return true;
            }
            if (packet.action === 'burst' || packet.action === 'wave') {
              const sequence = parseShellySequence(packet);
              if (sequence) void sequences.start(sequence);
              return true;
            }
            if (typeof packet.id !== 'string' || (sequences.running && packet.action !== 'refresh')) return true;
            let command: ShellyAction;
            if (packet.action === 'refresh' || packet.action === 'toggle') command = { action: packet.action };
            else if (packet.action === 'set' && typeof packet.on === 'boolean' && (packet.toggleAfter === undefined ||
                (typeof packet.toggleAfter === 'number' && Number.isFinite(packet.toggleAfter) && packet.toggleAfter > 0))) {
              command = { action: 'set', on: packet.on, toggleAfter: packet.toggleAfter as number | undefined };
            } else return true;
            void manager.run(packet.id, command);
            return true;
          }
        };
      }
    }
  };
}
