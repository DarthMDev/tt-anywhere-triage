import type { FastifyInstance } from "fastify";
import type { WsHub } from "../services/wsHub.js";

export function registerWsRoute(app: FastifyInstance, wsHub: WsHub): void {
  app.get("/ws", { websocket: true }, (socket) => {
    wsHub.register(socket);
  });
}
