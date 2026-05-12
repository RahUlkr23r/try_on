package com.virtualtryon.admin.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class AuditLogEntry {
    private String id; private String userId; private String action;
    private String resourceType; private String resourceId; private String ipAddress; private String createdAt;
}
