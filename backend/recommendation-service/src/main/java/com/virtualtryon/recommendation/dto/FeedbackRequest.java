package com.virtualtryon.recommendation.dto;

import lombok.Data;

@Data
public class FeedbackRequest {
    private String action; // clicked, purchased, liked, disliked
    private String jobId;
}
