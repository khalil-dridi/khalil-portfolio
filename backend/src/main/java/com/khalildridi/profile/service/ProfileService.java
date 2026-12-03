package com.khalildridi.profile.service;

import com.khalildridi.profile.dto.*;
import com.khalildridi.profile.entity.Profile;
import com.khalildridi.profile.exception.*;
import com.khalildridi.profile.mapper.ProfileMapper;
import com.khalildridi.profile.repository.ProfileRepository;
import com.khalildridi.profile.storage.*;
import jakarta.transaction.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Arrays;
import java.util.Objects;

@Service
public class ProfileService {
    private static final Logger log = LoggerFactory.getLogger(ProfileService.class);
    private final ProfileRepository repository;
    private final ProfileMapper mapper;
    private final ProfileImageStorageService storage;
    private final ResumeStorageService resumeStorage;
    private final ResumePdfValidator resumeValidator;
    public ProfileService(ProfileRepository repository, ProfileMapper mapper, ProfileImageStorageService storage,
                          ResumeStorageService resumeStorage, ResumePdfValidator resumeValidator) {
        this.repository=repository; this.mapper=mapper; this.storage=storage;
        this.resumeStorage=resumeStorage; this.resumeValidator=resumeValidator;
    }
    private Profile profile() { return repository.findById(1L).orElseThrow(ProfileNotFoundException::new); }
    @Transactional public PublicProfileResponse publicProfile() { return mapper.toPublic(profile()); }
    @Transactional public AdminProfileResponse adminProfile() { return mapper.toAdmin(profile()); }
    @Transactional public AdminProfileResponse update(ProfileUpdateRequest r) {
        validateUrl(r.resumeUrl(), "resumeUrl"); validateUrl(r.githubUrl(), "githubUrl"); validateUrl(r.linkedinUrl(), "linkedinUrl");
        Profile p=profile();
        String oldPublicId = null;
        String oldResourceType = null;
        if (r.resumeUrl() != null && !Objects.equals(r.resumeUrl(), p.getResumeUrl())) {
            oldPublicId = p.getResumePublicId();
            oldResourceType = p.getResumeResourceType();
            if (r.resumeUrl().isBlank()) p.clearResume(); else p.setExternalResumeUrl(r.resumeUrl());
        }
        p.update(r.firstName(),r.lastName(),r.professionalTitle(),r.biography(),r.email(),r.phone(),r.location(),null,r.githubUrl(),r.linkedinUrl(),r.availability());
        if (oldPublicId != null) deferDelete(oldPublicId, oldResourceType);
        return mapper.toAdmin(repository.save(p));
    }

    @Transactional
    public ResumeResponse uploadResume(MultipartFile file) {
        ResumePdfValidator.ValidatedResume validated = resumeValidator.validate(file);
        Profile profile = profile();
        String oldPublicId = profile.getResumePublicId();
        String oldResourceType = profile.getResumeResourceType();
        StoredResume fresh = resumeStorage.store(validated.bytes());
        try {
            profile.setCloudinaryResume(fresh.secureUrl(), fresh.publicId(), fresh.resourceType(), validated.filename());
            repository.saveAndFlush(profile);
        } catch (RuntimeException e) {
            safeDelete(fresh.publicId(), fresh.resourceType());
            throw e;
        }
        if (oldPublicId != null) deferDelete(oldPublicId, oldResourceType);
        deferDeleteOnRollback(fresh.publicId(), fresh.resourceType());
        return new ResumeResponse(fresh.secureUrl(), validated.filename());
    }

    @Transactional
    public void deleteResume() {
        Profile profile = profile();
        String oldPublicId = profile.getResumePublicId();
        String oldResourceType = profile.getResumeResourceType();
        if (profile.getResumeUrl() == null && oldPublicId == null) return;
        profile.clearResume();
        repository.saveAndFlush(profile);
        if (oldPublicId != null) deferDelete(oldPublicId, oldResourceType);
    }

    private void deferDelete(String publicId, String resourceType) {
        afterCompletion(() -> safeDelete(publicId, resourceType), null);
    }

    private void deferDeleteOnRollback(String publicId, String resourceType) {
        afterCompletion(() -> { }, () -> safeDelete(publicId, resourceType));
    }

    private void safeDelete(String publicId, String resourceType) {
        try { resumeStorage.delete(publicId, resourceType); }
        catch (RuntimeException e) { log.warn("Cloudinary resume cleanup did not complete"); }
    }
    private void validateUrl(String value, String field) {
        if (value == null || value.isBlank()) return;
        try { var uri=java.net.URI.create(value); if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) || uri.getHost()==null) throw new IllegalArgumentException(); }
        catch (IllegalArgumentException e) { throw new InvalidProfileException("Invalid URL for " + field); }
    }
    @Transactional
    public ProfileImageResponse upload(MultipartFile file) {
        Profile p = profile();

        StoredImage fresh = storage.store(file);

        String oldLocalKey = p.getProfileImagePath();
        String oldPublicId = p.getProfileImagePublicId();

        try {
            if (fresh.publicId() != null) {
                p.setCloudinaryProfileImage(
                        fresh.secureUrl(),
                        fresh.publicId(),
                        fresh.resourceType()
                );
            } else {
                p.setProfileImagePath(fresh.key());
            }

            repository.saveAndFlush(p);

        } catch (RuntimeException e) {
            deleteStoredImage(fresh.key(), fresh.publicId());
            throw e;
        }

        afterCompletion(
                () -> deleteStoredImage(oldLocalKey, oldPublicId),
                () -> deleteStoredImage(fresh.key(), fresh.publicId())
        );

        String imageUrl = fresh.secureUrl() != null
                ? fresh.secureUrl()
                : "/api/profile/image";

        return new ProfileImageResponse(imageUrl, fresh.contentType());
    }
    @Transactional
    public void deleteImage() {
        Profile p = profile();

        String oldLocalKey = p.getProfileImagePath();
        String oldPublicId = p.getProfileImagePublicId();

        if (oldLocalKey == null && oldPublicId == null) {
            return;
        }

        p.clearProfileImage();
        repository.saveAndFlush(p);

        afterCompletion(
                () -> deleteStoredImage(oldLocalKey, oldPublicId),
                null
        );
    }
    private void deleteStoredImage(String localKey, String publicId) {
        String reference = publicId != null ? publicId : localKey;

        if (reference == null || reference.isBlank()) {
            return;
        }

        try {
            storage.delete(reference);
        } catch (RuntimeException e) {
            log.warn("Profile image cleanup did not complete");
        }
    }
    private void afterCompletion(Runnable committed, Runnable rolledBack) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) { committed.run(); return; }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) { if (status == STATUS_COMMITTED) committed.run(); else if (rolledBack != null) rolledBack.run(); }
        });
    }
    public ImageContent image() {
        Profile p=profile(); String key=p.getProfileImagePath();
        if (key == null) throw new ProfileNotFoundException();
        String type=key.endsWith(".jpg")?"image/jpeg":key.endsWith(".png")?"image/png":"image/webp";
        try { return new ImageContent(storage.read(key), type); }
        catch (java.io.IOException e) { throw new ImageStorageException("Unable to read profile image", e); }
    }
    public record ImageContent(byte[] bytes, String contentType) {

        public ImageContent {
            bytes = Objects.requireNonNull(bytes).clone();
            contentType = Objects.requireNonNull(contentType);
        }

        @Override
        public byte[] bytes() {
            return bytes.clone();
        }

        @Override
        public boolean equals(Object object) {
            if (this == object) {
                return true;
            }

            if (!(object instanceof ImageContent other)) {
                return false;
            }

            return Arrays.equals(bytes, other.bytes)
                    && Objects.equals(contentType, other.contentType);
        }

        @Override
        public int hashCode() {
            return 31 * Arrays.hashCode(bytes)
                    + Objects.hashCode(contentType);
        }

        @Override
        public String toString() {
            return "ImageContent[bytes=" + bytes.length
                    + ", contentType=" + contentType + "]";
        }
    }
}
