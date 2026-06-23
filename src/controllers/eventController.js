import { eventBus } from '../utils/eventBus.js';

export const eventController = {
  stream(req, res) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 25000);

    eventBus.on('crm-event', send);

    req.on('close', () => {
      clearInterval(heartbeat);
      eventBus.off('crm-event', send);
    });
  },
};
