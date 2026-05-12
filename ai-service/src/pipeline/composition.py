"""Result Compositing Module"""
import logging
import numpy as np

logger = logging.getLogger(__name__)

class ResultCompositor:
    def compose(self, person: np.ndarray, warped_cloth: np.ndarray, mask: np.ndarray) -> np.ndarray:
        h, w = person.shape[:2]
        wh, ww = warped_cloth.shape[:2]
        if wh != h or ww != w:
            from PIL import Image
            warped_cloth = np.array(Image.fromarray(warped_cloth).resize((w, h)))
        m = mask.astype(np.float32)
        if m.ndim == 2:
            m = m[..., np.newaxis]
        cloth_mask = (np.mean(warped_cloth, axis=2) > 10).astype(np.float32)[..., np.newaxis]
        blend = m * cloth_mask
        result = (warped_cloth * blend + person * (1 - blend)).astype(np.uint8)
        return result
