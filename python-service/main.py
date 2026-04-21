"""
ShiftPilot Scheduler Service
FastAPI microservice wrapping the OR-Tools CP-SAT solver.
"""

import os
import asyncio
import httpx
from datetime import datetime
from fastapi import FastAPI, HTTPException, Security, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from models import GenerateRequest, CallbackPayload
from solver import solve

load_dotenv()

app = FastAPI(
    title="ShiftPilot Scheduler Service",
    description="OR-Tools CP-SAT scheduling engine",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer(auto_error=False)
SERVICE_SECRET = os.environ.get("SCHEDULER_SERVICE_SECRET", "dev-secret")


def verify_token(credentials: HTTPAuthorizationCredentials = Security(security)):
    if SERVICE_SECRET and SERVICE_SECRET != "dev-secret":
        if not credentials or credentials.credentials != SERVICE_SECRET:
            raise HTTPException(status_code=401, detail="Invalid token")
    return True


@app.get("/health")
async def health():
    return {"status": "ok", "timestamp": datetime.utcnow().isoformat()}


@app.post("/generate")
async def generate_schedule(
    req: GenerateRequest,
    _: bool = Depends(verify_token),
):
    """
    Run the CP-SAT solver in a thread pool so the event loop stays free.
    Calls the callback URL when done.
    """
    loop = asyncio.get_event_loop()
    result: CallbackPayload = await loop.run_in_executor(None, solve, req)

    # Fire callback to Next.js
    await _fire_callback(req.callback_url, result)

    return {"run_id": req.run_id, "status": result.status}


@app.post("/generate/sync")
async def generate_schedule_sync(
    req: GenerateRequest,
    _: bool = Depends(verify_token),
):
    """Synchronous variant — returns the full result in the response body (for testing)."""
    loop = asyncio.get_event_loop()
    result: CallbackPayload = await loop.run_in_executor(None, solve, req)
    return result


async def _fire_callback(callback_url: str, payload: CallbackPayload):
    """Send result back to the Next.js app."""
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                callback_url,
                json=payload.model_dump(),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {SERVICE_SECRET}",
                },
            )
            if response.status_code not in (200, 201):
                print(f"[callback] Non-OK response {response.status_code}: {response.text}")
    except Exception as e:
        print(f"[callback] Failed to reach {callback_url}: {e}")
