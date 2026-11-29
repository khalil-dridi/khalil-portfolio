package com.khalildridi.project.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "project")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Project {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 180)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(length = 1000)
    private String technologies;

    @Column(name = "background_image_path", length = 500)
    private String backgroundImagePath;

    @Column(name = "demo_video_path", length = 500)
    private String demoVideoPath;

    @Column(name = "background_image_url", length = 2048)
    private String backgroundImageUrl;

    @Column(name = "background_image_public_id", length = 255)
    private String backgroundImagePublicId;

    @Column(name = "background_image_provider", length = 20)
    private String backgroundImageProvider;

    @Column(name = "demo_video_url", length = 2048)
    private String demoVideoUrl;

    @Column(name = "demo_video_public_id", length = 255)
    private String demoVideoPublicId;

    @Column(name = "demo_video_provider", length = 20)
    private String demoVideoProvider;

    @Column(name = "github_url", length = 2048)
    private String githubUrl;

    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private LocalDateTime updatedAt;

    public Project(String title, String description, String technologies, String githubUrl) {
        this.title = title;
        this.description = description;
        this.technologies = technologies;
        this.githubUrl = githubUrl;
    }

    public void updateDetails(String title, String description, String technologies, String githubUrl) {
        this.title = title;
        this.description = description;
        this.technologies = technologies;
        this.githubUrl = githubUrl;
    }

    public void setBackgroundImagePath(String backgroundImagePath) {
        this.backgroundImagePath = backgroundImagePath;
        if (backgroundImagePath != null) {
            this.backgroundImageProvider = "LOCAL";
            this.backgroundImageUrl = null;
            this.backgroundImagePublicId = null;
        } else if (!"CLOUDINARY".equals(this.backgroundImageProvider)) {
            this.backgroundImageProvider = null;
            this.backgroundImageUrl = null;
            this.backgroundImagePublicId = null;
        }
    }

    public void setDemoVideoPath(String demoVideoPath) {
        this.demoVideoPath = demoVideoPath;
        if (demoVideoPath != null) {
            this.demoVideoProvider = "LOCAL";
            this.demoVideoUrl = null;
            this.demoVideoPublicId = null;
        } else if (!"CLOUDINARY".equals(this.demoVideoProvider)) {
            this.demoVideoProvider = null;
            this.demoVideoUrl = null;
            this.demoVideoPublicId = null;
        }
    }

    public void setBackgroundImage(StoredMedia media) {
        this.backgroundImagePath = media.path();
        this.backgroundImageUrl = media.url();
        this.backgroundImagePublicId = media.publicId();
        this.backgroundImageProvider = media.provider();
    }

    public void setDemoVideo(StoredMedia media) {
        this.demoVideoPath = media.path();
        this.demoVideoUrl = media.url();
        this.demoVideoPublicId = media.publicId();
        this.demoVideoProvider = media.provider();
    }

    public record StoredMedia(String path, String url, String publicId, String provider) { }
}
