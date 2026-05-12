"""
Cloth Warping Module (VITON-HD Style)
Warps clothing to fit the person's pose using TPS (Thin Plate Spline) transformation
"""
import logging
import numpy as np
import torch
from typing import List, Dict
from scipy.interpolate import griddata

logger = logging.getLogger(__name__)


class ClothWarper:
    """Cloth warping using VITON-HD inspired approach"""

    def __init__(self, device: torch.device):
        self.device = device
        logger.info("Cloth warping module initialized")

    def warp(
        self,
        person_image: np.ndarray,
        clothing_image: np.ndarray,
        human_mask: np.ndarray,
        clothing_mask: np.ndarray,
        pose_landmarks: List[Dict[str, float]]
    ) -> np.ndarray:
        """
        Warp clothing to fit the person's body shape.
        Uses pose landmarks to define source→target correspondence.
        """
        h, w = person_image.shape[:2]
        ch, cw = clothing_image.shape[:2]

        # Get key body landmarks for warping
        shoulders = self._get_landmarks(pose_landmarks, ["left_shoulder", "right_shoulder"])
        hips = self._get_landmarks(pose_landmarks, ["left_hip", "right_hip"])

        if not shoulders or not hips:
            logger.warning("Missing key landmarks, using simple resize")
            return self._simple_overlay(person_image, clothing_image, human_mask)

        # Calculate target clothing region
        left_shoulder = shoulders[0]
        right_shoulder = shoulders[1]
        left_hip = hips[0]
        right_hip = hips[1]

        # Define source points (clothing corners)
        src_points = np.array([
            [0, 0],
            [cw, 0],
            [0, ch],
            [cw, ch],
            [cw // 2, 0],
            [cw // 2, ch],
        ], dtype=np.float32)

        # Define target points (body positions)
        padding_x = (right_shoulder["x"] - left_shoulder["x"]) * 0.1
        dst_points = np.array([
            [left_shoulder["x"] - padding_x, left_shoulder["y"] - 10],
            [right_shoulder["x"] + padding_x, right_shoulder["y"] - 10],
            [left_hip["x"] - padding_x * 0.5, left_hip["y"] + 10],
            [right_hip["x"] + padding_x * 0.5, right_hip["y"] + 10],
            [(left_shoulder["x"] + right_shoulder["x"]) / 2, min(left_shoulder["y"], right_shoulder["y"]) - 15],
            [(left_hip["x"] + right_hip["x"]) / 2, max(left_hip["y"], right_hip["y"]) + 15],
        ], dtype=np.float32)

        # Apply perspective warping
        warped = self._perspective_warp(clothing_image, src_points, dst_points, (h, w))

        # Apply clothing mask
        warped_mask = self._perspective_warp(
            (clothing_mask * 255).astype(np.uint8)[..., np.newaxis].repeat(3, axis=2),
            src_points, dst_points, (h, w)
        )
        warped_mask = (warped_mask[:, :, 0] > 128).astype(np.float32)

        # Blend with human mask
        blend_mask = warped_mask * human_mask.astype(np.float32)
        blend_mask = blend_mask[..., np.newaxis]

        result = (warped * blend_mask + person_image * (1 - blend_mask)).astype(np.uint8)
        return result

    def _get_landmarks(self, landmarks: List[Dict], names: List[str]) -> List[Dict]:
        """Extract specific landmarks by name"""
        result = []
        for name in names:
            for lm in landmarks:
                if lm.get("name") == name:
                    result.append(lm)
                    break
        return result if len(result) == len(names) else []

    def _perspective_warp(self, image: np.ndarray, src: np.ndarray, dst: np.ndarray, 
                          output_size: tuple) -> np.ndarray:
        """Apply perspective transformation using point correspondences"""
        try:
            import cv2
            # Use first 4 points for perspective transform
            M = cv2.getPerspectiveTransform(src[:4], dst[:4])
            warped = cv2.warpPerspective(image, M, (output_size[1], output_size[0]),
                                         flags=cv2.INTER_LINEAR,
                                         borderMode=cv2.BORDER_CONSTANT, borderValue=0)
            return warped
        except ImportError:
            # Fallback: simple resize and place
            return self._simple_resize(image, dst, output_size)

    def _simple_resize(self, image: np.ndarray, dst: np.ndarray, output_size: tuple) -> np.ndarray:
        """Simple fallback: resize and place at target location"""
        from PIL import Image as PILImage
        result = np.zeros((*output_size, 3), dtype=np.uint8)

        x_min = int(max(0, dst[:, 0].min()))
        x_max = int(min(output_size[1], dst[:, 0].max()))
        y_min = int(max(0, dst[:, 1].min()))
        y_max = int(min(output_size[0], dst[:, 1].max()))

        target_w = x_max - x_min
        target_h = y_max - y_min

        if target_w > 0 and target_h > 0:
            img = PILImage.fromarray(image).resize((target_w, target_h), PILImage.LANCZOS)
            result[y_min:y_max, x_min:x_max] = np.array(img)

        return result

    def _simple_overlay(self, person: np.ndarray, clothing: np.ndarray, mask: np.ndarray) -> np.ndarray:
        """Simple overlay fallback when landmarks are missing"""
        from PIL import Image as PILImage
        h, w = person.shape[:2]
        cloth = PILImage.fromarray(clothing).resize((w // 2, h // 2), PILImage.LANCZOS)
        result = person.copy()
        ch, cw = np.array(cloth).shape[:2]
        x_off = (w - cw) // 2
        y_off = h // 4
        result[y_off:y_off+ch, x_off:x_off+cw] = np.array(cloth)
        return result
