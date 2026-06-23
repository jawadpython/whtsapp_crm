import { EventEmitter } from 'node:events';

class CrmEventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(200);
  }

  emitCrmEvent(type, payload = {}) {
    const event = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };

    this.emit('crm-event', event);
    return event;
  }
}

export const eventBus = new CrmEventBus();
