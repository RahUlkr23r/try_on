package com.virtualtryon.admin.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class AdminUserView {
    private String id; private String email; private String name;
    private String plan; private String status; private String joinedAt; private int totalTryOns;
}
