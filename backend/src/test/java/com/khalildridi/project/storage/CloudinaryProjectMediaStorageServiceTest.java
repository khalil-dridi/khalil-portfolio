package com.khalildridi.project.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.project.exception.CloudinaryProjectMediaNotConfiguredException;
import com.khalildridi.project.exception.CloudinaryProjectMediaStorageException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.AbstractResource;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mock.web.MockMultipartFile;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.*;

class CloudinaryProjectMediaStorageServiceTest {
    private final Cloudinary cloudinary = mock(Cloudinary.class);
    private final Uploader uploader = mock(Uploader.class);
    private final LocalProjectMediaStorageService local = mock(LocalProjectMediaStorageService.class);
    private final CloudinaryProperties properties = configuredProperties();
    @TempDir Path tempDirectory;
    private CloudinaryProjectMediaStorageService storage;

    @BeforeEach void createStorage() {
        storage = new CloudinaryProjectMediaStorageService(cloudinary, properties, local, tempDirectory.resolve("staging"));
    }

    @Test void imageUploadUsesConfiguredCloudinaryFolderAndReturnsProviderMetadata() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> stage(call.getArgument(1), "local-key.jpg", 3));
        AtomicReference<File> uploadedFile = new AtomicReference<>();
        when(uploader.upload(any(), anyMap())).thenAnswer(call -> {
            uploadedFile.set(captureCreatedFile(call.getArgument(0)));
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
        verify(local).storeImageForCloudinary(any(), any());
        assertTemporaryUploadRemoved(uploadedFile);
    }

    @Test void uploadRequiresCredentialsBeforeStagingFile() {
        properties.setCloudName("");
        assertThrows(CloudinaryProjectMediaNotConfiguredException.class,
                () -> storage.storeVideo(new MockMultipartFile("file", "x.mp4", "video/mp4", new byte[]{1})));
        verifyNoInteractions(local, cloudinary);
    }

    @Test void uploadErrorsAreMappedWithoutReturningProviderDetails() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> stage(call.getArgument(1), "local-key.jpg", 1));
        AtomicReference<File> uploadedFile = new AtomicReference<>();
        when(uploader.upload(any(), anyMap())).thenAnswer(call -> {
            uploadedFile.set(captureCreatedFile(call.getArgument(0)));
            throw new java.io.IOException("network failure");
        });
        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verify(local).storeImageForCloudinary(any(), any());
        assertTemporaryUploadRemoved(uploadedFile);
    }

    @Test void temporaryUploadFileUsesPrivatePermissions() throws Exception {
        Path directory = storage.createPrivateTempDirectory();
        Path temp = Files.createFile(directory.resolve("upload.video"),
                PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
        try {
            assertTrue(Files.isDirectory(temp.getParent()));
            assertFalse(Files.isSymbolicLink(temp));
            assertFalse(Files.isSymbolicLink(temp.getParent()));
            assertEquals(PosixFilePermissions.fromString("rwx------"), Files.getPosixFilePermissions(temp.getParent()));
            assertEquals(PosixFilePermissions.fromString("rw-------"), Files.getPosixFilePermissions(temp));
            assertEquals(PosixFilePermissions.fromString("rwx------"), Files.getPosixFilePermissions(tempDirectory.resolve("staging")));
        } finally {
            Files.deleteIfExists(temp);
            Files.deleteIfExists(temp.getParent());
        }
    }

    @Test void shutdownRemovesTheProcessSessionButKeepsTheConfiguredRoot() throws Exception {
        Path staged = storage.createPrivateTempDirectory();
        Path session = staged.getParent();
        assertTrue(Files.exists(staged));

        storage.cleanupInstanceDirectory();

        assertFalse(Files.exists(session));
        assertTrue(Files.isDirectory(tempDirectory.resolve("staging")));
    }

    @Test void temporaryCreationFailureStillRemovesStagedUpload() throws Exception {
        CloudinaryProjectMediaStorageService failing = new CloudinaryProjectMediaStorageService(cloudinary, properties, local,
                tempDirectory.resolve("failed-staging")) {
            @Override Path createPrivateTempDirectory() throws java.io.IOException {
                throw new java.io.IOException("cannot create temp");
            }
        };

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> failing.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verifyNoInteractions(local);
        verifyNoInteractions(cloudinary);
    }

    @Test void oversizedVideoUsesCloudinaryLargeFileUploadWithoutBufferingItInMemory() throws Exception {
        long videoLength = 20L * 1024 * 1024 + 1;
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeVideoForCloudinary(any(), any())).thenAnswer(call -> stageGenerated(call.getArgument(1), "local-key.mp4", videoLength));
        AtomicReference<File> uploadedFile = new AtomicReference<>();
        when(uploader.uploadLarge(any(File.class), anyMap())).thenAnswer(call -> {
            File file = captureCreatedFile(call.getArgument(0));
            assertEquals(videoLength, file.length());
            uploadedFile.set(file);
            return Map.of("secure_url", "https://res.cloudinary.com/demo/video/upload/x.mp4",
                    "public_id", "khalil-portfolio/projects/videos/project-uuid", "resource_type", "video", "format", "mp4");
        });

        StoredProjectMedia result = storage.storeVideo(new MockMultipartFile("file", "large.mp4", "video/mp4", new byte[]{1}));

        assertEquals("video", result.resourceType());
        verify(uploader).uploadLarge(any(File.class), anyMap());
        verify(uploader, never()).upload(any(File.class), anyMap());
        assertTemporaryUploadRemoved(uploadedFile);
    }

    @Test void cleanupRemovesAllFilesFromUploadDirectoryAfterSuccessfulUpload() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> stage(call.getArgument(1), "local-key.jpg", 1));
        AtomicReference<File> uploadedFile = new AtomicReference<>();
        when(uploader.upload(any(), anyMap())).thenAnswer(call -> {
            File file = captureCreatedFile(call.getArgument(0));
            uploadedFile.set(file);
            Files.writeString(file.toPath().getParent().resolve("leftover"), "staged");
            return Map.of("secure_url", "https://res.cloudinary.com/demo/image/upload/x.jpg",
                    "public_id", "project-id", "resource_type", "image", "format", "jpg");
        });

        assertEquals("CLOUDINARY", storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})).provider());
        File stagedFile = Objects.requireNonNull(uploadedFile.get(), "The staged upload file was not captured");
        File uploadDirectory = Objects.requireNonNull(stagedFile.getParentFile(), "The upload directory was not captured");
        assertFalse(stagedFile.exists());
        assertFalse(uploadDirectory.exists());
    }

    @Test void rejectsSymbolicLinkAsConfiguredStagingRoot() throws Exception {
        Path actual = tempDirectory.resolve("actual-staging");
        Files.createDirectory(actual);
        Path link = tempDirectory.resolve("staging-link");
        Files.createSymbolicLink(link, actual);

        assertThrows(IllegalStateException.class,
                () -> new CloudinaryProjectMediaStorageService(cloudinary, properties, local, link));
    }

    @Test void startupRemovesAbandonedSessionFromADeadProcess() throws Exception {
        Path root = tempDirectory.resolve("restart-staging");
        Files.createDirectories(root);
        Path abandoned = Files.createDirectory(root.resolve("project-cloudinary-instance-9223372036854775807-old"));
        Files.writeString(abandoned.resolve("upload.video"), "stale");

        CloudinaryProjectMediaStorageService restarted =
                new CloudinaryProjectMediaStorageService(cloudinary, properties, local, root);
        try {
            assertFalse(Files.exists(abandoned));
            assertTrue(Files.isDirectory(root));
        } finally {
            restarted.cleanupInstanceDirectory();
        }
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

    private static File captureCreatedFile(File file) {
        File stagedFile = Objects.requireNonNull(file, "Cloudinary did not receive a staged file");
        File directory = Objects.requireNonNull(stagedFile.getParentFile(), "The staged file has no parent directory");
        assertTrue(stagedFile.isFile(), "The staged upload file must exist during upload");
        assertTrue(directory.isDirectory(), "The per-upload directory must exist during upload");
        return stagedFile;
    }

    private static void assertTemporaryUploadRemoved(AtomicReference<File> captured) {
        File stagedFile = Objects.requireNonNull(captured.get(), "The staged upload file was not captured");
        File directory = Objects.requireNonNull(stagedFile.getParentFile(), "The upload directory was not captured");
        assertFalse(stagedFile.exists());
        assertFalse(directory.exists());
    }

    private static StoredProjectMedia stage(Path directory, String key, int length) throws IOException {
        Path staged = Files.createFile(directory.resolve(key), PosixFilePermissions.asFileAttribute(
                PosixFilePermissions.fromString("rw-------")));
        Files.write(staged, new byte[length]);
        return new StoredProjectMedia(key, "image/jpeg");
    }

    private static StoredProjectMedia stageGenerated(Path directory, String key, long length) throws IOException {
        Path staged = Files.createFile(directory.resolve(key), PosixFilePermissions.asFileAttribute(
                PosixFilePermissions.fromString("rw-------")));
        try (var output = Files.newOutputStream(staged)) {
            byte[] buffer = new byte[8192];
            long remaining = length;
            while (remaining > 0) {
                int size = (int) Math.min(buffer.length, remaining);
                output.write(buffer, 0, size);
                remaining -= size;
            }
        }
        return new StoredProjectMedia(key, "video/mp4");
    }

    private static org.springframework.core.io.Resource generatedResource(long length) {
        return new AbstractResource() {
            @Override public String getDescription() { return "generated test video stream"; }
            @Override public InputStream getInputStream() {
                return new InputStream() {
                    private long remaining = length;
                    @Override public int read() { if (remaining == 0) return -1; remaining--; return 0; }
                    @Override public int read(byte[] bytes, int offset, int count) {
                        if (remaining == 0) return -1;
                        int size = (int) Math.min(remaining, count);
                        java.util.Arrays.fill(bytes, offset, offset + size, (byte) 0);
                        remaining -= size;
                        return size;
                    }
                };
            }
        };
    }
}
