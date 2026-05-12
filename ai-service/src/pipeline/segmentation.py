"""
Human Segmentation Module
Uses U-Net architecture for human body parsing/segmentation
Separates the person from the background for try-on compositing
"""
import logging
import numpy as np
import torch
import torch.nn as nn
from PIL import Image

logger = logging.getLogger(__name__)


class HumanSegmenter:
    """Human body segmentation using U-Net"""

    def __init__(self, device: torch.device):
        self.device = device
        self.model = None
        self.input_size = (512, 512)

        try:
            # In production: load pre-trained U2-Net model
            # self.model = torch.hub.load('xuebinqin/U-2-Net', 'u2net', pretrained=True)
            # self.model.to(device).eval()
            logger.info("Human segmentation model initialized (placeholder mode)")
        except Exception as e:
            logger.warning(f"Failed to load segmentation model: {e}")

    def segment(self, image: np.ndarray) -> np.ndarray:
        """
        Segment human from background.
        Returns binary mask (H, W) where 1 = human, 0 = background.
        """
        h, w = image.shape[:2]

        if self.model is not None:
            # Preprocess
            img_tensor = self._preprocess(image)

            with torch.no_grad():
                output = self.model(img_tensor)
                if isinstance(output, tuple):
                    output = output[0]

            # Post-process to binary mask
            mask = output.squeeze().cpu().numpy()
            mask = (mask > 0.5).astype(np.uint8)

            # Resize back to original
            mask_img = Image.fromarray(mask * 255)
            mask_img = mask_img.resize((w, h), Image.NEAREST)
            return np.array(mask_img) // 255
        else:
            # Placeholder: create approximate mask using color thresholding
            logger.debug("Using placeholder segmentation")
            gray = np.mean(image, axis=2)
            mask = np.zeros((h, w), dtype=np.uint8)

            # Simple center-weighted mask
            cy, cx = h // 2, w // 2
            for y in range(h):
                for x in range(w):
                    dist = ((y - cy) / h) ** 2 + ((x - cx) / w) ** 2
                    if dist < 0.25 and gray[y, x] > 30:
                        mask[y, x] = 1

            return mask

    def _preprocess(self, image: np.ndarray) -> torch.Tensor:
        """Preprocess image for U-Net input"""
        img = Image.fromarray(image).resize(self.input_size, Image.BILINEAR)
        img_array = np.array(img).astype(np.float32) / 255.0
        img_tensor = torch.from_numpy(img_array.transpose(2, 0, 1)).unsqueeze(0)
        return img_tensor.to(self.device)
