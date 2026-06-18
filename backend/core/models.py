from core.imgtype_class import ImgTypeClassifier
from core.femur_det import FemurDetector
from core.aff_det import AFFDetector

models = {
    "imgtype": ImgTypeClassifier(),
    "femur_det": FemurDetector(),
    "aff_det": AFFDetector()
}