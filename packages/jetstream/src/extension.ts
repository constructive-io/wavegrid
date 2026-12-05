import type { BrainExtensionRegistration } from '@wavegrid/extensions';
import type { JetstreamConfig } from '@wavegrid/layout';

import { directJetstreamExecutor, JetstreamManager, type JetstreamPlugStatus } from './manager.js';
import { parseJetstreamAction, receiverJetstreamExecutor } from './receiver.js';

export interface JetstreamStatusMessage {
  type: 'jetstream_status';
  plugs: JetstreamPlugStatus[];
}

interface JetstreamSecretStore {
  getJetstreamLocalKey(project: string, plugId: string): string | undefined;
}

export function jetstreamExtension<Store extends JetstreamSecretStore>(config: JetstreamConfig): BrainExtensionRegistration<Store> {
  const { plugs, via, receiverId } = config;
  return {
    enabled: plugs.some(plug => plug.enabled),
    extension: {
      id: 'jetstream',
      setup(ctx) {
        const project = via === 'receiver' ? null : ctx.getProject();
        const remote = via === 'receiver' ?
          receiverJetstreamExecutor(receiverId, (id, packet) => ctx.sendToReceiver?.(id, packet) ?? false) : undefined;
        const execute = remote?.execute ?? directJetstreamExecutor(plugs, id =>
          project?.store.getJetstreamLocalKey(project.project, id));
        const message = (): JetstreamStatusMessage => ({ type: 'jetstream_status', plugs: manager.snapshot() });
        const manager = new JetstreamManager(plugs, execute, () => ctx.publish('operator', { ...message() }));
        return {
          start: () => manager.start(),
          stop() {
            manager.stop();
            remote?.stop();
          },
          onConnect: ({ principal }) => principal ? [{ ...message() }] : [],
          onReceiverMessage(packet, connection) {
            remote?.receive(packet, connection.receiverDeviceId);
            return undefined;
          },
          onOperatorMessage(packet, connection) {
            if (packet.type !== 'jetstream_control') return false;
            if (!connection?.principal || typeof packet.id !== 'string') return true;
            const operation = parseJetstreamAction(packet);
            if (operation) void manager.run(packet.id, operation);
            return true;
          }
        };
      }
    }
  };
}
