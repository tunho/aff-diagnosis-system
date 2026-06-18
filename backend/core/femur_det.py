import os
import torch
import torchvision.transforms as T

import net.transforms as myT
from net.build import build_detr
import misc as misc


class FemurDetector():
    def __init__(self, device=None):
        model_file = 'model/femur_det2.pth'

        opts = {
            'hidden_dim': 256,
            'position_embedding': 'sine',
            'lr_backbone': 0,
            'masks': True,
            'backbone': 'resnet50',
            'backbone_weights': None,
            'dilation': True,
            'dropout': 0,
            'nheads': 8,
            'dim_feedforward': 2048,
            'enc_layers': 6,
            'dec_layers': 6,
            'pre_norm': False,
            'num_classes': 3,
            'num_queries': 5,
            'aux_loss': False
        }

        if device is None:
            self.device = torch.device('cuda') if torch.cuda.is_available() else torch.device('cpu')
        else:
            self.device = torch.device(device)
        print(self.device)

        # ...
        # model
        model, postprocessors = build_detr(opts)
        chkpoint = torch.load(model_file, map_location='cpu')

        if os.path.splitext(model_file)[1] == '.pt':
            model.load_state_dict(chkpoint['model'])
        else:
            model.load_state_dict(chkpoint)

        #n_parameters = sum(p.numel() for p in model.parameters() if p.requires_grad)
        #with open('out/det_femur.txt', 'w') as f:
        #    f.write(str(model))
        #    f.write('\n\nnumber of params: {}\n'.format(n_parameters))
        model.eval()
        #torch.save(model.state_dict(), 'model/femur_det2.pth')
        self.model = model.to(self.device)

        # ...
        # preproc
        self._preproc = T.Compose([
            myT.SquarePad(),
            T.Resize(480),
            T.ToTensor()
        ])

        self._postproc = postprocessors

        self.classes = [
            'no_object',
            'lt_femur',
            'rt_femur',
            'no_object'
        ]

    def preproc(self, img):
        return self._preproc(img).unsqueeze(0)

    def postproc(self, y, input_size, orig_size):
        input_size = torch.tensor([input_size])
        ypp = self._postproc['bbox'](y, input_size)
        ypp = self._postproc['segm'](ypp, y, input_size, input_size)[0]

        scores, labels = ypp['scores'], ypp['labels']
        dets = []
        for i, (score, label) in enumerate(zip(scores, labels)):
            if score > 0.5 and self.classes[label] in ['lt_femur', 'rt_femur']:
                dets.append({k:v[i] for k, v in ypp.items()})

        scaling = max(*orig_size) / max(*input_size)
        for det in dets:
            det['boxes'] = det['boxes'] * scaling
            det['labels'] = self.classes[det['labels'].item()]

        return dets, ypp

    def detect(self, img):
        with torch.no_grad():
            x = self.preproc(img)
            y = self.model(x.to(self.device))
            y = {k:i.cpu() for k, i in y.items()}
            input_size = misc.imsize(x)
            orig_size = misc.imsize(img)
            dets, ypp = self.postproc(y, input_size, orig_size)

            # ...
            # debug
            '''
            npx = (x.squeeze(0).permute(1,2,0).numpy() * 255).astype(np.uint8).copy()
            scores, labels, boxes, masks = ypp['scores'], ypp['labels'], ypp['boxes'], ypp['masks']
            for score, label, box, mask in zip(scores, labels, boxes, masks):
                if score > 0.5 and self.classes[label] in ['lt_femur', 'rt_femur']:
                    box = box.numpy().astype(np.int32)
                    color = (255,55,55) if self.classes[label] == 'lt_femur' else (55,255,55)

                    mask = cv.cvtColor(mask.squeeze().cpu().numpy(), cv.COLOR_GRAY2BGR)
                    mask *= np.array(color, dtype=np.uint8)
                    blended = cv.addWeighted(npx, 0.6, mask, 0.4, 0)
                    npx[mask>0] = blended[mask>0]
                    cv.rectangle(npx, box[:2], box[2:], color)
            cv.imwrite('out/det_femur.jpg', npx)
            '''

        return dets
