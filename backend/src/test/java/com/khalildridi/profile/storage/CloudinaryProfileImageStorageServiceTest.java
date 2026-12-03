package com.khalildridi.profile.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.profile.exception.CloudinaryNotConfiguredException;
import com.khalildridi.profile.exception.ImageStorageException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.Map;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CloudinaryProfileImageStorageServiceTest {

    @TempDir
    Path directory;

    private Cloudinary cloudinary;
    private Uploader uploader;
    private CloudinaryProperties properties;
    private LocalProfileImageStorageService legacy;
    private CloudinaryProfileImageStorageService storage;

    @BeforeEach
    void setUp() {
        cloudinary = mock(Cloudinary.class);
        uploader = mock(Uploader.class);

        when(cloudinary.uploader()).thenReturn(uploader);

        properties = new CloudinaryProperties();
        properties.setCloudName("cloud");
        properties.setApiKey("key");
        properties.setApiSecret("secret");

        legacy = new LocalProfileImageStorageService(directory.toString());

        storage = new CloudinaryProfileImageStorageService(
                cloudinary, properties, legacy
        );
    }

    private MockMultipartFile validPng() {
        byte[] png = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pWQAAAAASUVORK5CYII="
        );

        return new MockMultipartFile(
                "file", "profile.png", "image/png", png
        );
    }

    @Test
    void uploadsProfileImageAndReturnsCloudinaryMetadata() throws Exception {

        when(uploader.upload(any(), anyMap())).thenReturn(Map.of(
                "secure_url", "https://res.cloudinary.com/cloud/image/upload/profile.png",
                "public_id", "khalil-portfolio/profile/images/profile-123",
                "resource_type", "image"
        ));

        StoredImage result = storage.store(validPng());

        assertThat(result.key()).isNull();
        assertThat(result.contentType()).isEqualTo("image/png");
        assertThat(result.secureUrl()).startsWith("https://");
        assertThat(result.publicId()).contains("profile-123");
        assertThat(result.resourceType()).isEqualTo("image");

        verify(uploader).upload(any(), anyMap());

        try (var files = Files.list(directory)) {
            assertThat(files.toList()).isEmpty();
        }
    }

    @Test
    void rejectsUploadWhenCloudinaryIsNotConfigured() {

        properties.setApiSecret("");

        assertThatThrownBy(() -> storage.store(validPng()))
                .isInstanceOf(CloudinaryNotConfiguredException.class);

        verifyNoInteractions(uploader);
    }

    @Test
    void cleansTemporaryFileWhenCloudinaryUploadFails() throws Exception {

        when(uploader.upload(any(), anyMap()))
                .thenThrow(new IOException("Upload failed"));

        assertThatThrownBy(() -> storage.store(validPng()))
                .isInstanceOf(ImageStorageException.class)
                .hasMessage("Cloudinary profile image upload failed");

        try (var files = Files.list(directory)) {
            assertThat(files.toList()).isEmpty();
        }
    }

    @Test
    void deletesCloudinaryProfileImage() throws Exception {

        when(uploader.destroy(eq("folder/profile-123"), anyMap()))
                .thenReturn(Map.of("result", "ok"));

        storage.delete("folder/profile-123");

        verify(uploader).destroy(eq("folder/profile-123"), anyMap());
    }

    @Test
    void supportsReadingAndDeletingLegacyLocalImages() throws Exception {

        StoredImage localImage = legacy.store(validPng());

        assertThat(storage.read(localImage.key()))
                .isNotEmpty();

        storage.delete(localImage.key());

        assertThat(directory.resolve(localImage.key()))
                .doesNotExist();

        verifyNoInteractions(uploader);
    }
    @Test
    void ignoresNullOrBlankImageReferences() {
        storage.delete(null);
        storage.delete(" ");

        verifyNoInteractions(uploader);
    }

    @Test
    void acceptsNotFoundWhenDeletingCloudinaryImage() throws Exception {
        when(uploader.destroy(eq("folder/missing"), anyMap()))
                .thenReturn(Map.of("result", "not found"));

        storage.delete("folder/missing");

        verify(uploader).destroy(eq("folder/missing"), anyMap());
    }

    @Test
    void rejectsDeletionWhenCloudinaryDoesNotConfirm() throws Exception {
        when(uploader.destroy(eq("folder/photo-123"), anyMap()))
                .thenReturn(Map.of("result", "error"));

        assertThatThrownBy(() -> storage.delete("folder/photo-123"))
                .isInstanceOf(ImageStorageException.class);
    }

    @Test
    void wrapsCloudinaryDeletionFailure() throws Exception {
        when(uploader.destroy(eq("folder/photo-123"), anyMap()))
                .thenThrow(new IOException("Deletion failed"));

        assertThatThrownBy(() -> storage.delete("folder/photo-123"))
                .isInstanceOf(ImageStorageException.class)
                .hasMessage("Cloudinary profile image deletion failed");
    }

    @Test
    void rejectsDeletionWhenCloudinaryIsNotConfigured() {
        properties.setApiSecret("");

        assertThatThrownBy(() -> storage.delete("folder/photo-123"))
                .isInstanceOf(CloudinaryNotConfiguredException.class);

        verifyNoInteractions(uploader);
    }
}