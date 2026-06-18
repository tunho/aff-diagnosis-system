import os
import tqdm
import torch
import torchvision
import torchvision.transforms as T

import net.transforms as myT
from net.build import build_detr

import misc as misc


class AFFDetector():
    def __init__(self, device=None):
        model_file = 'model/aff_det.pth'

        opts = {
            'hidden_dim': 256,
            'position_embedding': 'sine',
            'lr_backbone': 0,
            'masks': False,
            'backbone': 'resnet50',
            'backbone_weights': None,
            'dilation': True,
            'dropout': 0,
            'nheads': 8,
            'dim_feedforward': 2048,
            'enc_layers': 6,
            'dec_layers': 6,
            'pre_norm': False,
            'num_classes': 2,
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
        #with open('out/det_aff.txt', 'w') as f:
        #    f.write(str(model))
        #    f.write('\n\nnumber of params: {}\n'.format(n_parameters))
        model.eval()
        #torch.save(model.state_dict(), 'model/aff_det.pth')
        self.model = model.to(self.device)

        # ...
        # preproc
        self._preproc = T.Compose([
            myT.PadIfNeeded(640, 640),
            T.ToTensor()
        ])

        self._postproc = postprocessors['bbox']

        self.classes = ['no_object', 'aff']
        self.bs = 8  # batch_size

    def detect(self, img, femur_mask=None):
        with torch.no_grad():
            xs, offsets = self.preproc(img, femur_mask)
            #print(len(xs), 'patches')

            all_ys = []
            with tqdm.tqdm(range(len(xs)), desc='- Detecting AFFs') as bar:
                for i in range(0, len(xs), self.bs):
                    batch_xs = xs[i:i+self.bs].to(self.device)
                    #print(f'- batch {i}: {len(batch_xs)} patches')
                    batch_ys = self.model(batch_xs)
                    batch_ys = {k: v.cpu() for k, v in batch_ys.items()}
                    all_ys.append(batch_ys)
                    bar.update(len(batch_xs))

            ys = {k: torch.cat([batch_ys[k] for batch_ys in all_ys], dim=0) for k in all_ys[0].keys()}

            input_size = misc.imsize(xs)
            ypps = self.postproc(ys, input_size, offsets)

            return ypps

    def preproc(self, img, mask):
        patches, origins = self._extract_patches(img, 640, 320, mask)
        patches = [self._preproc(patch) for patch in patches]
        patches = torch.stack(patches)

        return patches, origins

    def postproc(self, ys, input_size, offsets):
        n = len(ys['pred_logits'])
        patch_sizes = torch.stack([torch.tensor(input_size)] * n)
        ypps = self._postproc(ys, patch_sizes)

        dets = []
        for ypp, offset in zip(ypps, offsets):
            for bbox, label, score in zip(ypp['boxes'], ypp['labels'], ypp['scores']):
                if score < 0.5 or self.classes[label] != 'aff':
                    continue

                bbox = bbox + torch.tensor([*offset, *offset])
                dets.append({
                    'boxes': bbox,
                    'labels': label,
                    'scores': score,
                })

        if len(dets) > 1:
            boxes = torch.stack([det['boxes'] for det in dets])
            scores = torch.tensor([det['scores'] for det in dets])
            indices = torchvision.ops.nms(boxes, scores, iou_threshold=0.5)
            dets = [dets[i] for i in indices]

        return dets

    def _extract_patches(self, img, size, step, mask):
        img_h, img_w = misc.imsize(img)

        patches = []
        origins = []

        for y1 in range(0, img_h, step):
            for x1 in range(0, img_w, step):
                x2 = min(x1 + size, img_w)
                y2 = min(y1 + size, img_h)
                patch_w = x2 - x1
                patch_h = y2 - y1

                if patch_w < size/2 or patch_h < size/2:
                    continue
                if mask is not None:
                    non_zeros = mask[y1:y2, x1:x2].sum()
                    if non_zeros == 0:
                        continue

                patch = img.crop((x1, y1, x2, y2))
                patches.append(patch)
                origins.append((x1, y1))

        return patches, origins
