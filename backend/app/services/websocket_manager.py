import asyncio
from typing import List

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.loop = None

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        # Store the running event loop of the main thread
        if not self.loop:
            try:
                self.loop = asyncio.get_running_loop()
            except RuntimeError:
                pass

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def send_personal_message(self, message: dict, websocket: WebSocket):
        await websocket.send_json(message)

    async def broadcast(self, message: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                pass

    def broadcast_threadsafe(self, message: dict):
        """
        Thread-safe broadcast for background workers/threads.
        Schedules the coroutine on the main event loop.
        """
        if self.loop and self.loop.is_running():
            asyncio.run_coroutine_threadsafe(self.broadcast(message), self.loop)
        else:
            # Fallback if loop is not captured or running
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    asyncio.run_coroutine_threadsafe(self.broadcast(message), loop)
                else:
                    loop.run_until_complete(self.broadcast(message))
            except Exception:
                # Last resort fallback
                new_loop = asyncio.new_event_loop()
                try:
                    new_loop.run_until_complete(self.broadcast(message))
                finally:
                    new_loop.close()

manager = ConnectionManager()

