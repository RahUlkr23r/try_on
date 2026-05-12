"""
Clothing Segmentation Module
Uses DeepLab v3+ for clothing item segmentation and mask extraction
"""
import logging
import numpy as np
import torch
from PIL import Image

logger = logging.getLogger(__name__)


class ClothingSegmenter:
    """Clothing segmentation using DeepLab v3+"""

    def __init__(self, device: torch.device):
        self.device = device
        self.model = None

        try:
            # In production: load fine-tuned DeepLab v3+ for clothing
            # self.model = torch.hub.load('pytorch/vision:v0.10.0', 'deeplabv3_resnet101', pretrained=True)
            # self.model.to(device).eval()
            logger.info("Clothing segmentation initialized (placeholder mode)")
        except Exception as e:
            logger.warning(f"Failed to load clothing segmentation model: {e}")

    def segment(self, clothing_image: np.ndarray) -> np.ndarray:
        """
        Segment clothing from background.
        Returns binary mask (H, W) where 1 = clothing, 0 = background.
        """
        h, w = clothing_image.shape[:2]

        if self.model is not None:
            img_tensor = self._preprocess(clothing_image)
            with torch.no_grad():
                output = self.model(img_tensor)
                if isinstance(output, dict):
                    output = output['out']
                predictions = output.squeeze().argmax(0).cpu().numpy()

            # Map clothing classes to binary mask
            clothing_classes = [5, 6, 7, 8, 9, 10]  # PASCAL VOC clothing classes
            mask = np.isin(predictions, clothing_classes).astype(np.uint8)
            mask_img = Image.fromarray(mask * 255).resize((w, h), Image.NEAREST)
            return np.array(mask_img) // 255
        else:
            # Placeholder: assume most of the image is clothing
            mask = np.ones((h, w), dtype=np.uint8)
            # Remove border
            border = min(h, w) // 20
            mask[:border, :] = 0
            mask[-border:, :] = 0
            mask[:, :border] = 0
            mask[:, -border:] = 0
            return mask

    def _preprocess(self, image: np.ndarray) -> torch.Tensor:
        """Preprocess image for DeepLab input"""
        img = Image.fromarray(image).resize((513, 513), Image.BILINEAR)
        img_array = np.array(img).astype(np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406])
        std = np.array([0.229, 0.224, 0.225])
        img_array = (img_array - mean) / std
        return torch.from_numpy(img_array.transpose(2, 0, 1).astype(np.float32)).unsqueeze(0).to(self.device)
