import random
import torchvision.transforms.functional as TF

import misc as misc


class SquarePad:
    Align_LeftTop = 0
    Align_RightTop = 1
    Align_RightBottom = 2
    Align_LeftBottom = 3
    Align_Center = 4
    Align_Random = 5

    def __init__(self, align=Align_LeftTop):
        self.align = align

    def __call__(self, img):
        align = self.align if self.align < self.Align_Random else random.randrange(0, self.Align_Random)
        im_h, im_w = misc.imsize(img)
        pad_lr = 0 if im_w >= im_h else (im_h-im_w)
        pad_tb = 0 if im_h >= im_w else (im_w-im_h)

        if align == self.Align_LeftTop:
            padding = [0, 0, pad_lr, pad_tb]
        elif align == self.Align_RightTop:
            padding = [pad_lr, 0, 0, pad_tb]
        elif align == self.Align_RightBottom:
            padding = [pad_lr, pad_tb, 0, 0]
        elif align == self.Align_LeftBottom:
            padding = [0, pad_tb, pad_lr, 0]
        else:
            padding = [pad_lr//2, pad_tb//2, (pad_lr+1)//2, (pad_tb+1)//2]

        return TF.pad(img, padding)


class Split_R:
    def __call__(self, img):
        """
        Extracts the R channel from the provided RGB image.

        Args:
        img (PIL.Image): An RGB image.

        Returns:
        PIL.Image: The R channel of the input image.
        """
        if img.mode != 'RGB':
            raise ValueError("Input image must be RGB.")
        return img.split()[0]


class PadIfNeeded:
    def __init__(self, tar_width=None, tar_height=None):
        self.tar_w = tar_width if tar_width is not None else 0
        self.tar_h = tar_height if tar_height is not None else 0

    def __call__(self, img):
        h, w = misc.imsize(img)
        if (h < self.tar_h or w < self.tar_w):
            pad_h = max(0, self.tar_h - h)
            pad_w = max(0, self.tar_w - w)
            padding = (0, 0, pad_w, pad_h)  # (left, right, top, bottom)
            img = TF.pad(img, padding)
        return img
