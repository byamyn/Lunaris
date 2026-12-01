(() => {
  "use strict";

  function createLocalSocket() {
    const listeners = new Map();
    const pending = [];
    let localSocket = null;
    const dispatch = (event, payload) => {
      for (const callback of listeners.get(event) || []) callback(payload);
    };
    const proxy = {
      on(event, callback) {
        const callbacks = listeners.get(event) || [];
        callbacks.push(callback);
        listeners.set(event, callbacks);
        if (localSocket) localSocket.on(event, callback);
        return proxy;
      },
      emit(event, payload, ack) {
        if (localSocket) localSocket.emit(event, payload, ack);
        else pending.push([event, payload, ack]);
        return proxy;
      },
      getFriends() { return Promise.resolve([]); }
    };

    const script = document.createElement("script");
    script.src = "/socket.io/socket.io.js";
    script.onload = () => {
      if (typeof window.io !== "function") {
        dispatch("connect_error", new Error("server_unavailable"));
        return;
      }
      let guest = "";
      try {
        guest = localStorage.getItem("lunaris_guest") || crypto.randomUUID();
        localStorage.setItem("lunaris_guest", guest);
      } catch {
        guest = String(Math.random()).slice(2) + Date.now();
      }
      localSocket = window.io({ auth: { token: "guest:" + guest }, reconnection: true });
      for (const [event, callbacks] of listeners) {
        for (const callback of callbacks) localSocket.on(event, callback);
      }
      for (const [event, payload, ack] of pending.splice(0)) localSocket.emit(event, payload, ack);
    };
    script.onerror = () => dispatch("connect_error", new Error("server_unavailable"));
    document.head.appendChild(script);
    return proxy;
  }

  function create() {
    if (location.hostname === "localhost" || location.hostname === "127.0.0.1" || location.port === "3001") {
      return createLocalSocket();
    }
    const listeners = new Map();
    let client = null;
    let channel = null;
    let heartbeat = null;
    let connected = false;

    const dispatch = (event, payload) => {
      for (const callback of listeners.get(event) || []) {
        try { callback(payload); } catch (error) { console.error("Lunaris listener failed", error); }
      }
    };

    const socket = {
      on(event, callback) {
        const callbacks = listeners.get(event) || [];
        callbacks.push(callback);
        listeners.set(event, callbacks);
        return socket;
      },
      emit(event, payload, ack) {
        void send(event, payload).then(result => {
          if (typeof ack === "function") ack(result);
        }).catch(() => {
          const result = { ok: false, error: "server_error" };
          if (typeof ack === "function") ack(result);
        });
        return socket;
      },
      async getFriends() {
        const { data } = await client.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("unauthorized");
        const response = await fetch("/api/friends", {
          headers: { authorization: "Bearer " + token }, cache: "no-store"
        });
        if (!response.ok) throw new Error("friends_unavailable");
        const result = await response.json();
        return Array.isArray(result.friends) ? result.friends : [];
      }
    };

    async function send(event, payload = {}) {
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return { ok: false, error: "unauthorized" };
      const response = await fetch("/api/room", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "authorization": "Bearer " + token
        },
        body: JSON.stringify({ event, payload }),
        cache: "no-store"
      });
      let result;
      try { result = await response.json(); }
      catch { result = { ok: false, error: "server_error" }; }
      if (!response.ok && result?.ok !== false) return { ok: false, error: "server_error" };
      if (result?.error === "room_conflict" && event !== "presence:heartbeat") void send("presence:heartbeat");
      return result;
    }

    async function connect() {
      try {
        const configResponse = await fetch("/api/config", { cache: "force-cache" });
        if (!configResponse.ok) throw new Error("config_missing");
        const config = await configResponse.json();
        if (!window.supabase?.createClient) throw new Error("supabase_client_missing");

        client = window.supabase.createClient(config.url, config.publishableKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
        });

        client.auth.onAuthStateChange((_event, session) => {
          if (session?.user?.is_anonymous) {
            void client.auth.signOut();
            return;
          }
          if (session?.access_token) client.realtime.setAuth(session.access_token);
        });

        const { data, error } = await client.auth.getSession();
        if (error || !data.session || data.session.user.is_anonymous) {
          if (data.session?.user?.is_anonymous) void client.auth.signOut();
          throw new Error("unauthorized");
        }

        const userId = data.session.user.id;
        client.realtime.setAuth(data.session.access_token);
        channel = client.channel("user:" + userId, { config: { private: true } });
        for (const event of ["state", "chat:msg", "chat:history", "room:invite:received"]) {
          channel.on("broadcast", { event }, message => {
            dispatch(event, message?.payload ?? message);
          });
        }
        channel.subscribe(status => {
          if (status === "SUBSCRIBED") {
            connected = true;
            dispatch("connect");
            dispatch("server:ready", { userId });
            void send("presence:heartbeat");
          } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            if (connected) dispatch("disconnect");
            connected = false;
          }
        });

        heartbeat = window.setInterval(() => {
          if (connected) void send("presence:heartbeat");
        }, 15_000);
      } catch (error) {
        dispatch("connect_error", new Error(error?.message === "unauthorized" ? "unauthorized" : "server_unavailable"));
        dispatch("disconnect");
      }
    }

    void connect();
    return socket;
  }

  window.LunarisRealtime = { create };
})();
