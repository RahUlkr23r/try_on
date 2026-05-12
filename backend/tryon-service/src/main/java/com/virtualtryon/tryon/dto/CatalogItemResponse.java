package com.virtualtryon.tryon.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CatalogItemResponse {
    private String id; private String name; private String brand; private String category;
    private String color; private String imageUrl; private String thumbnailUrl;
}
