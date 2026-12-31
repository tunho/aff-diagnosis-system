from fastapi import APIRouter, UploadFile, File
import tempfile
import os
import cv2 as cv
import numpy as np
import base64


from core.study import Study
from core.models import models

router = APIRouter()

# static 폴더 경로
STATIC_DIR = "app/static/aff_det_folder"
os.makedirs(STATIC_DIR, exist_ok=True)

@router.post("/upload/predict")
async def predict_image(file: UploadFile = File(...)):
    contents = await file.read()

    # 원본 확장자 유지 (없으면 DICOM으로 처리)
    ext = os.path.splitext(file.filename)[1].lower() or ".dcm"

    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        tmp.write(contents)
        tmp_path = tmp.name

    # Study가 영상을 메모리로 읽으므로 임시 파일은 바로 지운다 (환자 영상이 서버에 남지 않도록)
    try:
        study = Study(filepath=tmp_path)
    finally:
        os.remove(tmp_path)

    # 1. 이미지 타입 분류
    imgtype = None
    if 'imgtype' in models:
        model = models['imgtype']
        imgtype = study.classify_imgtype(model)

    # 2. Femur detect
    if 'femur_det' in models and imgtype in [
        "femur_apoblique_left", "femur_apoblique_right", "femur_lateral_left", "femur_lateral_right",
        "hip_abduction_both", "hip_adduction_left", "hip_adduction_right", "hip_ap_both",
        "hip_axiolateral_left", "hip_axiolateral_right", "hip_dunn45_both", "hip_dunn45_left",
        "hip_dunn45_right", "hip_dunn90_both", "hip_dunn90_left", "hip_dunn90_right",
        "hip_lateral_left", "hip_lateral_right", "hip_oblique_left", "hip_oblique_right",
        "knee_apoblique_both", "knee_apoblique_left", "knee_apoblique_right",
        "knee_lateral_left", "knee_lateral_right", "pelvis_ap_both", "pelvis_inlet_both",
        "pelvis_oblique_left", "pelvis_oblique_right", "pelvis_outlet_both"
    ]:
        model = models['femur_det']
        study.detect_femur(model)

    # 3. AFF detect
    dets = []
    result_image_b64 = None
    if 'aff_det' in models:
        model = models['aff_det']
        dets = study.detect_aff(model)

        img_disp = study.source_numpy().copy()
        for det in dets:
            bbox = det['boxes'].numpy().astype(np.int32)
            x1, y1, x2, y2 = bbox
            cv.rectangle(img_disp, (x1-10, y1-10), (x2+10, y2+10), (0,0,255), 5)

        success, buffer = cv.imencode(".jpg", img_disp)
        if success:
            result_image_b64 = base64.b64encode(buffer).decode("utf-8")

    return {
        "imgtype": imgtype,
        "aff_count": len(dets),
        "result_image": result_image_b64,
    }