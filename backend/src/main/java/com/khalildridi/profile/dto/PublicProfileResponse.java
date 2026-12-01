package com.khalildridi.profile.dto;

public record PublicProfileResponse(String firstName, String lastName, String professionalTitle,
        String biography, String email, String phone, String location, String profileImageUrl,
        String resumeUrl, String githubUrl, String linkedinUrl, boolean availability,
        String cloudinaryCloudName) {
    public PublicProfileResponse(String firstName, String lastName, String professionalTitle,
            String biography, String email, String phone, String location, String profileImageUrl,
            String resumeUrl, String githubUrl, String linkedinUrl, boolean availability) {
        this(firstName, lastName, professionalTitle, biography, email, phone, location,
                profileImageUrl, resumeUrl, githubUrl, linkedinUrl, availability, null);
    }
}
