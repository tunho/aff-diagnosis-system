import PIL
import numpy as np
import torch

from PySide6.QtGui import QImage


def imsize(img):
    """

    Parameters
    ----------
    img : PIL Image, torch.Tensor, np.ndarray
        DESCRIPTION.

    Raises
    ------
    NotImplementedError
        DESCRIPTION.

    Returns
    -------
    tuple of (height, width)
        DESCRIPTION.

    """
    if type(img) == PIL.Image.Image:
        return img.size[::-1]
    elif type(img) == torch.Tensor:
        return tuple(img.shape[-2:])
    elif type(img) == np.ndarray:
        return tuple(img.shape[:2])

    raise NotImplementedError('un supported image type')


def qpixmap_to_numpy(pixmap):
    image = pixmap.toImage()

    width = image.width()
    height = image.height()
    fmt = image.format()

    if fmt == QImage.Format_RGB32:
        channels = 4
    elif fmt == QImage.Format_RGB888:
        channels = 3
    else:
        raise ValueError("Unsupported QImage format")

    ptr = image.bits()
    arr = np.frombuffer(ptr, dtype=np.uint8).reshape((height, width, channels))

    if fmt == QImage.Format_RGB32:
        arr = arr[:, :, :3].copy()  # Drop the alpha channel

    return arr
