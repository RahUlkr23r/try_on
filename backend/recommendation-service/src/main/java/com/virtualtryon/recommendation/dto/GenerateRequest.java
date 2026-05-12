package com.virtualtryon.recommendation.dto;

import lombok.*; import java.util.List;

@Data public class GenerateRequest { private String jobId; private int limit = 10; private boolean includeExternal = true; }

@Data @Builder @NoArgsConstructor @AllArgsConstructor
class _Holder {} // force file creation
