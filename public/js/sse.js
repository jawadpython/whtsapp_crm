const Sse = {
  source: null,
  handlers: new Map(),

  connect() {
    if (this.source) return;

    this.source = new EventSource('/api/events/stream');

    this.source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const handlers = this.handlers.get(data.type) ?? [];
        handlers.forEach((handler) => handler(data.payload));
        const allHandlers = this.handlers.get('*') ?? [];
        allHandlers.forEach((handler) => handler(data));
      } catch {
        // Ignore malformed events
      }
    };

    this.source.onerror = () => {
      this.source?.close();
      this.source = null;
      setTimeout(() => this.connect(), 5000);
    };
  },

  on(type, handler) {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, []);
    }
    this.handlers.get(type).push(handler);
    this.connect();
  },

  disconnect() {
    this.source?.close();
    this.source = null;
  },
};

window.Sse = Sse;
