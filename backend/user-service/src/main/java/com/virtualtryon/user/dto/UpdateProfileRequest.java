package com.virtualtryon.user.dto;

import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateProfileRequest {
    @Size(max = 100) private String firstName;
    @Size(max = 100) private String lastName;
    @Size(max = 20) private String phone;
    @Size(max = 500) private String profileImageUrl;
    @Size(max = 1000) private String bio;
    @Size(max = 20) private String gender;
}
