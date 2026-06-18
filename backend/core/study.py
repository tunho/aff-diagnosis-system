import cv2 as cv
import numpy as np
import PIL

import misc as misc


class Study(object):
    def __init__(self, filepath=None, npimg=None):
        self.img = {}  # path, binary, numpy
        self.results = {}
        
        # 이미지를 numpy배열로  
        if filepath is not None and misc.is_image_file(filepath):
            self.img['path'] = filepath
            with open(filepath, 'rb') as fd:
                self.img['binary'] = fd.read()
                nparr = np.frombuffer(self.img['binary'], dtype=np.uint8)
                self.img['numpy'] = cv.imdecode(nparr, cv.IMREAD_COLOR)
        # 경로가 아닌 바로 numpy로 주어졌을 때
        elif npimg is not None:
            self.img['path'] = 'clipboard'
            self.img['binary'] = None
            self.img['numpy'] = npimg
            
    # numpy를 PIL로 변환
    def source_image(self):
        if 'numpy' in self.img:
            return PIL.Image.fromarray(self.img['numpy'])    # .convert('RGB')
        return None
    # numpy를 반환
    def source_numpy(self):
        if 'numpy' in self.img:
            return self.img['numpy']
        return None
    # 이미지 타입 반환
    def imgtype(self):
        if 'imgtype' in self.results:
            return str(self.results['imgtype'])
        return 'unknown'
    # 분류 모델 사용
    def classify_imgtype(self, model):
        img = self.source_image()
        y = model.predict(img)
        self.results['imgtype'] = model.classes[y]
        return self.results['imgtype']
    
    # 대퇴골 검출 
    def detect_femur(self, model):
        img = self.source_image()
        y = model.detect(img)
        self.results['det_femur'] = y
        return y
    # 비전형적 대퇴골 검출
    def detect_aff(self, model):
        img = self.source_image()

        mask = None
        if 'det_femur' in self.results:
            femur_dets = self.results['det_femur']
            masks = [det['masks'].detach().cpu().numpy() for det in femur_dets]
            mask = masks[0] if len(masks) == 1 else np.maximum.reduce(masks)
            mask = mask.squeeze(0)

            img_h, img_w = misc.imsize(img)
            max_size = max(img_h, img_w)
            mask = cv.resize(mask, (max_size, max_size), interpolation=cv.INTER_NEAREST)
            mask = mask[:img_h, :img_w]

        y = model.detect(img, mask)
        self.results['det_aff'] = y
        return y
