import os
import time
import uuid
import shutil
import subprocess
import cv2
import numpy as np
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from ultralytics import YOLO

app = FastAPI(title="Marrakech CleanVision YOLO API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs("uploads", exist_ok=True)
os.makedirs("outputs", exist_ok=True)
app.mount("/outputs", StaticFiles(directory="outputs"), name="outputs")

MODEL_PATH = os.getenv("YOLO_MODEL_PATH", "yolov8s_dechet_2cls_best.onnx")
IMGSZ = int(os.getenv("YOLO_IMGSZ", "1024"))
CONF_THRESH = float(os.getenv("YOLO_CONF", "0.25"))
MAX_VIDEO_FRAMES = int(os.getenv("MAX_VIDEO_FRAMES", "600"))
MAX_STREAM_DURATION_SEC = int(os.getenv("MAX_STREAM_DURATION_SEC", "30"))
MAX_OUT_WIDTH = int(os.getenv("MAX_OUT_WIDTH", "1280"))

model = YOLO(MODEL_PATH, task="detect")


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "model": MODEL_PATH,
        "classes": ["dechet_isole", "dechet_non_isole"],
    }


def classify_status(non_isole: int, isole: int, red_th: int = 4) -> str:
    if non_isole >= 1 or isole >= red_th:
        return "red"
    if isole >= 1:
        return "yellow"
    return "green"


def ensure_uint8_bgr(img, target_w: int, target_h: int):
    if img is None or not isinstance(img, np.ndarray) or img.size == 0:
        return np.zeros((target_h, target_w, 3), dtype=np.uint8)
    if img.dtype != np.uint8:
        img = np.clip(img, 0, 255).astype(np.uint8)
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    elif img.ndim == 3 and img.shape[2] == 4:
        img = cv2.cvtColor(img, cv2.COLOR_BGRA2BGR)
    if img.shape[1] != target_w or img.shape[0] != target_h:
        img = cv2.resize(img, (target_w, target_h), interpolation=cv2.INTER_LINEAR)
    return np.ascontiguousarray(img, dtype=np.uint8)


def encode_h264(src_video: str, dst_mp4: str) -> str:
    if not os.path.isfile(src_video) or os.path.getsize(src_video) == 0:
        return dst_mp4
    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", src_video,
                "-vcodec", "libx264", "-pix_fmt", "yuv420p",
                "-movflags", "+faststart",
                dst_mp4,
            ],
            check=True,
            timeout=120,
        )
        if os.path.isfile(src_video) and src_video != dst_mp4:
            try:
                os.remove(src_video)
            except OSError:
                pass
        return dst_mp4
    except Exception as exc:
        print(f"[AVERTISSEMENT] Encodage H.264 impossible ({exc}), conservation du fichier source.")
        return src_video


def run_video_inference(
    source,
    conf: float = CONF_THRESH,
    red_th: int = 4,
    is_stream: bool = False,
    duration_sec: int = 6,
) -> dict:
    if hasattr(model, "predictor") and model.predictor is not None:
        model.predictor = None

    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        raise RuntimeError(f"Impossible d'ouvrir la source vidéo/flux : {source}")

    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        if fps is None or fps <= 1.0 or fps > 120.0 or np.isnan(fps):
            fps = 25.0

        w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)

        first_frame = None
        if w <= 0 or h <= 0:
            ok0, f0 = cap.read()
            if not ok0 or f0 is None:
                raise RuntimeError("Impossible de lire la première image de la vidéo.")
            h, w = f0.shape[:2]
            first_frame = f0

        if w > MAX_OUT_WIDTH:
            scale_ratio = MAX_OUT_WIDTH / float(w)
            w = MAX_OUT_WIDTH
            h = max(2, int(round(h * scale_ratio)))

        w = max(2, w if w % 2 == 0 else w - 1)
        h = max(2, h if h % 2 == 0 else h - 1)

        if is_stream:
            safe_duration = min(max(int(duration_sec), 1), MAX_STREAM_DURATION_SEC)
            max_frames = int(fps * safe_duration)
        else:
            safe_duration = None
            max_frames = MAX_VIDEO_FRAMES

        job_id = uuid.uuid4().hex[:8]
        raw_out = os.path.join("outputs", f"{job_id}_raw.avi")
        final_out = os.path.join("outputs", f"{job_id}_out.mp4")
        frames_dir = os.path.join("outputs", f"{job_id}_frames")

        writer = cv2.VideoWriter(raw_out, cv2.VideoWriter_fourcc(*"MJPG"), float(fps), (w, h))
        use_frame_fallback = not writer.isOpened()
        if use_frame_fallback:
            os.makedirs(frames_dir, exist_ok=True)

        ids_isole = set()
        ids_non_isole = set()
        max_sim_isole = 0
        max_sim_non_isole = 0
        confs = []
        timeline = []
        frame_idx = 0
        write_fail_count = 0
        consecutive_read_fails = 0
        t_start = time.time()

        def process_single_frame(frame_bgr, f_idx):
            nonlocal max_sim_isole, max_sim_non_isole, write_fail_count, use_frame_fallback
            clean_frame = ensure_uint8_bgr(frame_bgr, w, h)

            res = model.track(clean_frame, imgsz=IMGSZ, conf=conf, persist=True, verbose=False)[0]
            plotted = res.plot(line_width=2, font_size=12) if res is not None else clean_frame
            annotated = ensure_uint8_bgr(plotted, w, h)

            if not use_frame_fallback:
                ok_w = writer.write(annotated)
                if not ok_w:
                    write_fail_count += 1
                    if write_fail_count >= 3:
                        use_frame_fallback = True
                        os.makedirs(frames_dir, exist_ok=True)
                        cv2.imwrite(os.path.join(frames_dir, f"frame_{f_idx:05d}.jpg"), annotated)
                    elif write_fail_count == 1:
                        print(f"[AVERTISSEMENT] Repli automatique vers assemblage FFmpeg (frame {f_idx}).")
            else:
                cv2.imwrite(os.path.join(frames_dir, f"frame_{f_idx:05d}.jpg"), annotated)

            c_isole = 0
            c_non_isole = 0
            if res is not None and res.boxes is not None and len(res.boxes) > 0:
                cls_list = res.boxes.cls.int().cpu().tolist()
                conf_list = res.boxes.conf.cpu().tolist()
                track_list = (
                    res.boxes.id.int().cpu().tolist()
                    if res.boxes.id is not None
                    else [None] * len(cls_list)
                )
                confs.extend(conf_list)

                for cid, tid in zip(cls_list, track_list):
                    if cid == 0:
                        c_isole += 1
                        if tid is not None:
                            ids_isole.add(int(tid))
                    elif cid == 1:
                        c_non_isole += 1
                        if tid is not None:
                            ids_non_isole.add(int(tid))

            max_sim_isole = max(max_sim_isole, c_isole)
            max_sim_non_isole = max(max_sim_non_isole, c_non_isole)
            timeline.append({
                "time_sec": round(f_idx / float(fps), 2),
                "dechet_isole": int(c_isole),
                "dechet_non_isole": int(c_non_isole),
            })

        try:
            if first_frame is not None:
                process_single_frame(first_frame, frame_idx)
                frame_idx += 1

            while cap.isOpened():
                if max_frames is not None and frame_idx >= max_frames:
                    break
                if safe_duration is not None and (time.time() - t_start) >= safe_duration:
                    break

                ok, frame = cap.read()
                if not ok or frame is None:
                    consecutive_read_fails += 1
                    if is_stream and consecutive_read_fails < 15:
                        time.sleep(0.05)
                        continue
                    break

                consecutive_read_fails = 0
                process_single_frame(frame, frame_idx)
                frame_idx += 1
        finally:
            if writer is not None:
                writer.release()

        if use_frame_fallback and os.path.isdir(frames_dir):
            try:
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-loglevel", "error",
                        "-framerate", str(float(fps)),
                        "-i", os.path.join(frames_dir, "frame_%05d.jpg"),
                        "-vcodec", "libx264", "-pix_fmt", "yuv420p",
                        "-movflags", "+faststart",
                        final_out,
                    ],
                    check=True,
                    timeout=120,
                )
                out_file = final_out
            finally:
                shutil.rmtree(frames_dir, ignore_errors=True)
                if os.path.isfile(raw_out):
                    try:
                        os.remove(raw_out)
                    except OSError:
                        pass
        else:
            out_file = encode_h264(raw_out, final_out)

        uniq_isole = len(ids_isole) if ids_isole else max_sim_isole
        uniq_non_isole = len(ids_non_isole) if ids_non_isole else max_sim_non_isole
        status = classify_status(uniq_non_isole, uniq_isole, red_th=red_th)

        return {
            "status": status,
            "unique_isole_count": int(uniq_isole),
            "unique_non_isole_count": int(uniq_non_isole),
            "max_simultaneous_isole": int(max_sim_isole),
            "max_simultaneous_non_isole": int(max_sim_non_isole),
            "avg_confidence": round(float(np.mean(confs)), 3) if confs else 0.0,
            "annotated_video_url": f"/outputs/{os.path.basename(out_file)}",
            "timeline": timeline,
        }
    finally:
        cap.release()


@app.post("/api/analyze-video")
async def analyze_video(file: UploadFile = File(...), red_threshold: int = Form(4)):
    safe_name = os.path.basename(file.filename or "video.mp4")
    in_path = os.path.join("uploads", f"{uuid.uuid4().hex[:8]}_{safe_name}")
    try:
        with open(in_path, "wb") as f:
            f.write(await file.read())
        return await run_in_threadpool(
            run_video_inference,
            in_path,
            conf=CONF_THRESH,
            red_th=red_threshold,
            is_stream=False,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if os.path.isfile(in_path):
            try:
                os.remove(in_path)
            except OSError:
                pass


class StreamRequest(BaseModel):
    stream_url: str
    duration_sec: int = 6
    red_threshold: int = 4


@app.post("/api/analyze-stream")
async def analyze_stream(req: StreamRequest):
    raw_src = req.stream_url.strip()
    if not raw_src:
        raise HTTPException(status_code=400, detail="stream_url est vide.")
    src = int(raw_src) if raw_src.isdigit() else raw_src
    try:
        return await run_in_threadpool(
            run_video_inference,
            src,
            conf=CONF_THRESH,
            red_th=req.red_threshold,
            is_stream=True,
            duration_sec=req.duration_sec,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc