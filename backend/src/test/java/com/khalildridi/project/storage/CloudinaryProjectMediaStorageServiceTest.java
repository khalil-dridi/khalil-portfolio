package com.khalildridi.project.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.project.exception.CloudinaryProjectMediaNotConfiguredException;
import com.khalildridi.project.exception.CloudinaryProjectMediaStorageException;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mock.web.MockMultipartFile;

import java.util.Map;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.*;

class CloudinaryProjectMediaStorageServiceTest {
    private final Cloudinary cloudinary = mock(Cloudinary.class);
    private final Uploader uploader = mock(Uploader.class);
    private final LocalProjectMediaStorageService local = mock(LocalProjectMediaStorageService.class);
    private final CloudinaryProperties properties = configuredProperties();
    private final CloudinaryProjectMediaStorageService storage =
            new CloudinaryProjectMediaStorageService(cloudinary, properties, local);

    @Test void imageUploadUsesConfiguredCloudinaryFolderAndReturnsProviderMetadata() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImage(any())).thenReturn(new StoredProjectMedia("local-key.jpg", "image/jpeg"));
        when(local.readImage("local-key.jpg")).thenReturn(new ByteArrayResource(new byte[]{1, 2, 3}));
        var uploadedFile = new java.util.concurrent.atomic.AtomicReference<java.io.File>();
        when(uploader.upload(any(), anyMap())).thenAnswer(call -> {
            uploadedFile.set((java.io.File) call.getArgument(0));
            return Map.of("secure_url", "https://res.cloudinary.com/demo/image/upload/x.jpg",
                "public_id", "khalil-portfolio/projects/images/project-uuid", "resource_type", "image", "format", "jpg");
        });

        StoredProjectMedia stored = storage.storeImage(new MockMultipartFile("file", "name.jpg", "image/jpeg", new byte[]{1}));

        assertEquals("CLOUDINARY", stored.provider());
        assertEquals("image", stored.resourceType());
        assertEquals("jpg", stored.format());
        assertEquals("https://res.cloudinary.com/demo/image/upload/x.jpg", stored.secureUrl());
        assertEquals("khalil-portfolio/projects/images/project-uuid", stored.publicId());
        assertNull(stored.key());
        var options = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(uploader).upload(any(), options.capture());
        assertEquals("image", options.getValue().get("resource_type"));
        assertEquals("khalil-portfolio/projects/images", options.getValue().get("folder"));
        verify(local).deleteImage("local-key.jpg");
        assertFalse(uploadedFile.get().exists());
        assertFalse(uploadedFile.get().getParentFile().exists());
    }

    @Test void uploadRequiresCredentialsBeforeStagingFile() {
        properties.setCloudName("");
        assertThrows(CloudinaryProjectMediaNotConfiguredException.class,
                () -> storage.storeVideo(new MockMultipartFile("file", "x.mp4", "video/mp4", new byte[]{1})));
        verifyNoInteractions(local, cloudinary);
    }

    @Test void uploadErrorsAreMappedWithoutReturningProviderDetails() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImage(any())).thenReturn(new StoredProjectMedia("local-key.jpg", "image/jpeg"));
        when(local.readImage("local-key.jpg")).thenReturn(new ByteArrayResource(new byte[]{1}));
        var uploadedFile = new java.util.concurrent.atomic.AtomicReference<java.io.File>();
        when(uploader.upload(any(), anyMap())).thenAnswer(call -> {
            uploadedFile.set((java.io.File) call.getArgument(0));
            throw new java.io.IOException("network failure");
        });
        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verify(local).deleteImage("local-key.jpg");
        assertFalse(uploadedFile.get().exists());
        assertFalse(uploadedFile.get().getParentFile().exists());
    }

    @Test void temporaryUploadFileUsesPrivatePermissions() throws Exception {
        Path temp = storage.createPrivateTempFile(".video");
        try {
            assertTrue(Files.isDirectory(temp.getParent()));
            try {
                assertEquals(PosixFilePermissions.fromString("rwx------"), Files.getPosixFilePermissions(temp.getParent()));
                assertEquals(PosixFilePermissions.fromString("rw-------"), Files.getPosixFilePermissions(temp));
            } catch (UnsupportedOperationException ignored) {
                // Non-POSIX providers use their secure temporary-directory ACL.
            }
        } finally {
            Files.deleteIfExists(temp);
            Files.deleteIfExists(temp.getParent());
        }
    }

    @Test void temporaryCreationFailureStillRemovesStagedUpload() throws Exception {
        CloudinaryProjectMediaStorageService failing = new CloudinaryProjectMediaStorageService(cloudinary, properties, local) {
            @Override Path createPrivateTempFile(String suffix) throws java.io.IOException {
                throw new java.io.IOException("cannot create temp");
            }
        };
        when(local.storeImage(any())).thenReturn(new StoredProjectMedia("local-key.jpg", "image/jpeg"));
        when(local.readImage("local-key.jpg")).thenReturn(new ByteArrayResource(new byte[]{1}));

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> failing.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verify(local).deleteImage("local-key.jpg");
        verifyNoInteractions(cloudinary);
    }

    @Test void cloudinaryDeletionUsesStoredPublicIdAndResourceType() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.destroy(eq("khalil-portfolio/projects/images/project-uuid"), anyMap()))
                .thenReturn(Map.of("result", "ok"));
        storage.deleteImage("khalil-portfolio/projects/images/project-uuid");
        var options = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(uploader).destroy(eq("khalil-portfolio/projects/images/project-uuid"), options.capture());
        assertEquals("image", options.getValue().get("resource_type"));
    }

    @Test void cloudinaryDeletionFailureIsMappedAndNeverCallsRealNetwork() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.destroy(eq("khalil-portfolio/projects/videos/project-uuid"), anyMap()))
                .thenThrow(new java.io.IOException("network failure"));
        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.deleteVideo("khalil-portfolio/projects/videos/project-uuid"));
    }

    private static CloudinaryProperties configuredProperties() {
        CloudinaryProperties properties = new CloudinaryProperties();
        properties.setCloudName("demo"); properties.setApiKey("key"); properties.setApiSecret("secret");
        return properties;
    }
}
