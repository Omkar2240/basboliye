import asyncio
import base64
import io
import json
import logging
import wave
from typing import Any

import httpx
import websockets

from app.config import settings
from app.errors import ServiceConfigError, TranscriptionError
from app.schemas.food import TranscriptionResponse

logger = logging.getLogger("basboliye.stt")

INDIAN_FOOD_KEYTERMS = (
    "biryani, paneer, masala dosa, vada pav, misal pav, poha, dal chawal, "
    "tandoori, butter chicken, chole bhature, pav bhaji, momos, thali, "
    "khichdi, paratha, samosa, lassi, chai, rupees, ₹150, ₹200, ₹250, ₹300"
)


def _require_sarvam_key() -> str:
    key = settings.sarvam_api_key.strip()
    if not key:
        raise ServiceConfigError("Sarvam AI Speech-to-Text", "SARVAM_API_KEY")
    return key


async def _transcribe_via_websocket(audio_bytes: bytes, api_key: str) -> TranscriptionResponse:
    """Stream 16kHz audio to Sarvam AI realtime WebSocket (saaras:v3-realtime)."""
    ws_url = f"{settings.sarvam_ws_url}?model=saaras:v3-realtime&mode=codemix&language-code=unknown"
    headers = {"Api-Subscription-Key": api_key}

    async with websockets.connect(ws_url, additional_headers=headers, open_timeout=8) as ws:
        config_msg = {
            "type": "config",
            "prompt": INDIAN_FOOD_KEYTERMS,
        }
        await ws.send(json.dumps(config_msg))

        audio_b64 = base64.b64encode(audio_bytes).decode("ascii")
        await ws.send(
            json.dumps(
                {
                    "audio": {
                        "data": audio_b64,
                        "sample_rate": "16000",
                        "encoding": "audio/wav",
                    }
                }
            )
        )
        await ws.send(json.dumps({"type": "flush"}))

        transcript_parts: list[str] = []
        language_code: str | None = None
        request_id: str | None = None

        while True:
            try:
                raw = await asyncio.wait_for(ws.recv(), timeout=10.0)
            except asyncio.TimeoutError:
                break
            payload: dict[str, Any] = json.loads(raw)
            msg_type = payload.get("type")
            if msg_type == "error":
                err_detail = payload.get("data", {}).get("message") or str(payload)
                raise TranscriptionError(f"Sarvam WebSocket error: {err_detail}")
            if msg_type == "data":
                data = payload.get("data", {})
                text = (data.get("transcript") or "").strip()
                if text:
                    transcript_parts.append(text)
                language_code = data.get("language_code") or language_code
                request_id = data.get("request_id") or request_id
                if data.get("is_final", True):
                    break

        final_text = " ".join(transcript_parts).strip()
        if not final_text:
            raise TranscriptionError(
                "Could not hear clear speech from the recording. Please repeat or check background noise.",
                code="UNCLEAR_AUDIO",
            )
        return TranscriptionResponse(
            transcript=final_text,
            language_code=language_code,
            provider="sarvam_ws",
            request_id=request_id,
        )


async def _transcribe_via_rest(
    audio_bytes: bytes,
    filename: str,
    api_key: str,
    mime_type: str = "audio/wav",
) -> TranscriptionResponse:
    """Fallback to Sarvam AI REST API (saaras:v4) strictly when WebSocket is unavailable."""
    headers = {"api-subscription-key": api_key}
    files = {"file": (filename or "recording.wav", audio_bytes, mime_type or "audio/wav")}
    data = {
        "model": "saaras:v4",
        "mode": "codemix",
        "language_code": "unknown",
        "prompt": INDIAN_FOOD_KEYTERMS,
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(settings.sarvam_rest_url, headers=headers, files=files, data=data)

    if resp.status_code >= 400:
        raise TranscriptionError(
            f"Sarvam AI REST error ({resp.status_code}): {resp.text}",
            code="SARVAM_API_ERROR",
        )

    body = resp.json()
    transcript = (body.get("transcript") or "").strip()
    if not transcript:
        raise TranscriptionError(
            "Sarvam AI returned an empty transcript. Please speak clearly and try again.",
            code="UNCLEAR_AUDIO",
        )

    return TranscriptionResponse(
        transcript=transcript,
        language_code=body.get("language_code"),
        provider="sarvam_rest",
        request_id=body.get("request_id"),
    )


def _convert_to_16k_wav(audio_bytes: bytes) -> bytes:
    """Decode any mobile/web audio container (e.g. m4a/aac/webm) into 16kHz mono 16-bit PCM WAV."""
    import av

    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    out_buf = io.BytesIO()
    try:
        with av.open(io.BytesIO(audio_bytes)) as in_container:
            if not in_container.streams.audio:
                raise TranscriptionError("No audio stream found in recording.", code="UNCLEAR_AUDIO")
            stream = in_container.streams.audio[0]
            with wave.open(out_buf, "wb") as wav_out:
                wav_out.setnchannels(1)
                wav_out.setsampwidth(2)
                wav_out.setframerate(16000)
                for frame in in_container.decode(stream):
                    for resampled in resampler.resample(frame):
                        wav_out.writeframes(bytes(resampled.planes[0]))
                for resampled in resampler.resample(None):
                    wav_out.writeframes(bytes(resampled.planes[0]))
    except TranscriptionError:
        raise
    except Exception as exc:
        logger.exception("Audio decode/resample failed")
        raise TranscriptionError(f"Failed to decode recorded audio: {exc}") from exc
    return out_buf.getvalue()


async def transcribe_audio_with_sarvam(
    audio_bytes: bytes,
    filename: str = "recording.wav",
    mime_type: str = "audio/wav",
) -> TranscriptionResponse:
    """Transcribe audio using Sarvam AI WebSocket first, switching to Sarvam REST only if WS is unavailable."""
    api_key = _require_sarvam_key()
    if not audio_bytes or len(audio_bytes) < 128:
        raise TranscriptionError(
            "Recorded audio is empty or too short.",
            code="UNCLEAR_AUDIO",
            action_hint="Hold or tap the microphone and speak for at least 1 second.",
        )

    if not audio_bytes.startswith(b"RIFF"):
        try:
            import av  # noqa: F401

            audio_bytes = _convert_to_16k_wav(audio_bytes)
            filename = "recording.wav"
            mime_type = "audio/wav"
        except ImportError:
            logger.info("PyAV not installed; sending original %s audio directly to Sarvam AI.", mime_type)

    try:
        return await _transcribe_via_websocket(audio_bytes, api_key)
    except TranscriptionError:
        raise
    except Exception as ws_exc:
        logger.warning("Sarvam WebSocket unavailable (%s); switching to Sarvam REST.", ws_exc)
        return await _transcribe_via_rest(audio_bytes, filename, api_key, mime_type=mime_type)
