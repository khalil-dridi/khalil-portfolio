package com.khalildridi.profile.mapper;

import com.khalildridi.profile.dto.*;
import com.khalildridi.profile.entity.Profile;
import com.khalildridi.config.CloudinaryProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class ProfileMapper {
    private static final String IMAGE_URL = "/api/profile/image";
    private final CloudinaryProperties cloudinaryProperties;

    @Autowired
    public ProfileMapper(CloudinaryProperties cloudinaryProperties) {
        this.cloudinaryProperties = cloudinaryProperties;
    }

    public ProfileMapper() {
        this(new CloudinaryProperties());
    }

    public PublicProfileResponse toPublic(Profile p) {
        return new PublicProfileResponse(
                p.getFirstName(),
                p.getLastName(),
                p.getProfessionalTitle(),
                p.getBiography(),
                p.getEmail(),
                p.getPhone(),
                p.getLocation(),
                resolveProfileImageUrl(p),
                p.getResumeUrl(),
                p.getGithubUrl(),
                p.getLinkedinUrl(),
                p.isAvailability(),
                cloudinaryProperties.getCloudName()
        );
    }

    public AdminProfileResponse toAdmin(Profile p) {
        return new AdminProfileResponse(
                p.getId(),
                p.getFirstName(),
                p.getLastName(),
                p.getProfessionalTitle(),
                p.getBiography(),
                p.getEmail(),
                p.getPhone(),
                p.getLocation(),
                resolveProfileImageUrl(p),
                p.getResumeUrl(),
                p.getGithubUrl(),
                p.getLinkedinUrl(),
                p.isAvailability(),
                p.getCreatedAt(),
                p.getUpdatedAt()
        );
    }

    private String resolveProfileImageUrl(Profile p) {
        if (p.getProfileImageUrl() != null && !p.getProfileImageUrl().isBlank()) {
            return p.getProfileImageUrl();
        }

        return p.getProfileImagePath() == null ? null : IMAGE_URL;
    }
}
