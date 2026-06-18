import os
import torch
import torchvision
import torchvision.transforms as T

import net.transforms as myT


class ImgTypeClassifier():
    def __init__(self, device=None):
        model_file = 'model/imgtype_swin.pth'

        self.num_classes = 32

        if device is None:
            self.device = torch.device('cuda') if torch.cuda.is_available() else torch.device('cpu')
        else:
            self.device = torch.device(device)
        print(self.device)

        # ...
        # model
        model = getattr(torchvision.models, 'swin_v2_t')()
        num_ftrs = model.head.in_features
        model.head = torch.nn.Linear(num_ftrs, self.num_classes)
        chkpoint = torch.load(model_file, map_location='cpu')

        if os.path.splitext(model_file)[1] == '.pt':
            model.load_state_dict(chkpoint['model'])
        else:
            model.load_state_dict(chkpoint)

        model.eval()
        #torch.save(model.state_dict(), 'model/imgtype_swin.pth')
        self.model = model.to(self.device)

        # ...
        # preproc
        self._preproc = T.Compose([
            T.Resize(256),
            myT.SquarePad(myT.SquarePad.Align_Center),
            T.Resize(224),
            T.ToTensor()
        ])

        # ...
        # classes
        self.classes = [
            "femur_apoblique_left",
            "femur_apoblique_right",
            "femur_lateral_left",
            "femur_lateral_right",
            "hip_abduction_both",
            "hip_adduction_left",
            "hip_adduction_right",
            "hip_ap_both",
            "hip_axiolateral_left",
            "hip_axiolateral_right",
            "hip_dunn45_both",
            "hip_dunn45_left",
            "hip_dunn45_right",
            "hip_dunn90_both",
            "hip_dunn90_left",
            "hip_dunn90_right",
            "hip_lateral_left",
            "hip_lateral_right",
            "hip_oblique_left",
            "hip_oblique_right",
            "knee_apoblique_both",
            "knee_apoblique_left",
            "knee_apoblique_right",
            "knee_lateral_left",
            "knee_lateral_right",
            "orthororentgenogram_both",
            "others",
            "pelvis_ap_both",
            "pelvis_inlet_both",
            "pelvis_oblique_left",
            "pelvis_oblique_right",
            "pelvis_outlet_both"
        ]

    def preproc(self, img):
        return self._preproc(img)

    def postproc(self, y):
        _, ypp = torch.max(y.cpu(), 1)
        return ypp[0]

    def predict(self, img):
        with torch.no_grad():
            x = self.preproc(img).unsqueeze(0)
            y = self.model(x.to(self.device))
            ypp = self.postproc(y.cpu())

        return ypp
