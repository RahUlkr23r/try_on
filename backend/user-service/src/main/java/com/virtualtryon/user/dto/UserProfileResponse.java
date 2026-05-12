package com.virtualtryon.user.dto;

import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class UserProfileResponse {
    private String id;
    private String email;
    private String username;
    private String firstName;
    private String lastName;
    private String phone;
    private String profileImageUrl;
    private String bio;
    private String gender;
    private String subscriptionTier;
    private String createdAt;
}
