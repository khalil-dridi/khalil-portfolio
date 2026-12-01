package com.khalildridi.project.storage;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.project.exception.CloudinaryProjectMediaNotConfiguredException;
import com.khalildridi.project.exception.CloudinaryProjectMediaStorageException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.io.AbstractResource;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mock.web.MockMultipartFile;
import org.slf4j.LoggerFactory;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.nio.file.attribute.PosixFilePermission;
import java.util.EnumSet;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.assertj.core.api.Assertions.assertThat;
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

    @Test void providerDiagnosticsRedactCredentialsAndControlCharacters() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> stage(call.getArgument(1), "local-key.jpg", 1));
        properties.setApiKey("cloudinary-api-key-123");
        properties.setApiSecret("cloudinary-api-secret-456");
        String providerMessage = "cloudinary://user:cloudinary-api-secret-456@host/path "
                + "api_key=cloudinary-api-key-123 Bearer abc123\nunsafe";
        when(uploader.upload(any(), anyMap())).thenThrow(new IOException(providerMessage, new IOException()));

        Logger logger = (Logger) LoggerFactory.getLogger(CloudinaryProjectMediaStorageService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            assertThrows(CloudinaryProjectMediaStorageException.class,
                    () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        String diagnostic = appender.list.stream().map(ILoggingEvent::getFormattedMessage)
                .filter(message -> message.contains("Project media Cloudinary upload failed"))
                .findFirst().orElseThrow();
        assertThat(diagnostic).contains("cloudinary://[REDACTED]", "api_key=[REDACTED]", "Bearer [REDACTED]", "No provider message");
        assertThat(diagnostic).doesNotContain("user:cloudinary-api-secret-456", "api_key=cloudinary-api-key-123",
                "Bearer abc123", "\nunsafe");
    }

    @ParameterizedTest
    @ValueSource(strings = {"secure_url", "public_id", "resource_type", "format"})
    void incompleteCloudinaryResponseIsRejectedAndPrivateStageIsCleaned(String missingField) throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> stage(call.getArgument(1), "local-key.jpg", 1));
        Map<String, String> response = new java.util.HashMap<>(validImageResponse());
        response.remove(missingField);
        when(uploader.upload(any(), anyMap())).thenAnswer(call -> {
            captureCreatedFile(call.getArgument(0));
            return response;
        });

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verify(uploader).upload(any(), anyMap());
        verifyPrivateSessionContainsNoUploadDirectories();
    }

    @Test void rejectsStagedFileWithPermissionsBeyondOwner() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> {
            StoredProjectMedia staged = stage(call.getArgument(1), "local-key.jpg", 1);
            Files.setPosixFilePermissions(((Path) call.getArgument(1)).resolve(staged.key()),
                    PosixFilePermissions.fromString("rw-r-----"));
            return staged;
        });

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verifyNoInteractions(cloudinary);
        verifyPrivateSessionContainsNoUploadDirectories();
    }

    @Test void rejectsSymlinkReturnedAsStagedUploadFile() throws Exception {
        Path outside = Files.writeString(tempDirectory.resolve("outside-upload"), "private content");
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> {
            Path directory = call.getArgument(1);
            StoredProjectMedia staged = stage(directory, "local-key.jpg", 1);
            Path stagedFile = directory.resolve(staged.key());
            Files.delete(stagedFile);
            Files.createSymbolicLink(stagedFile, outside);
            return staged;
        });

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verifyNoInteractions(cloudinary);
        verifyPrivateSessionContainsNoUploadDirectories();
    }

    @Test void rejectsDirectoryReturnedAsStagedUploadFile() throws Exception {
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> {
            Path directory = call.getArgument(1);
            Path staged = Files.createDirectory(directory.resolve("local-key.jpg"),
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
            return new StoredProjectMedia(staged.getFileName().toString(), "image/jpeg");
        });

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verifyNoInteractions(cloudinary);
        verifyPrivateSessionContainsNoUploadDirectories();
    }

    @Test void rejectsCloudinaryResponseWithUnexpectedResourceType() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> stage(call.getArgument(1), "local-key.jpg", 1));
        when(uploader.upload(any(), anyMap())).thenReturn(Map.of("secure_url", "https://res.cloudinary.com/demo/image/upload/x.jpg",
                "public_id", "project-id", "resource_type", "video", "format", "jpg"));

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verifyPrivateSessionContainsNoUploadDirectories();
    }

    @ParameterizedTest
    @ValueSource(strings = {"secure_url", "public_id", "resource_type", "format"})
    void blankCloudinaryResponseMetadataIsRejectedAndPrivateStageIsCleaned(String blankField) throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeImageForCloudinary(any(), any())).thenAnswer(call -> stage(call.getArgument(1), "local-key.jpg", 1));
        Map<String, String> response = new java.util.HashMap<>(validImageResponse());
        response.put(blankField, " ");
        when(uploader.upload(any(), anyMap())).thenAnswer(call -> {
            captureCreatedFile(call.getArgument(0));
            return response;
        });

        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.storeImage(new MockMultipartFile("file", "x.jpg", "image/jpeg", new byte[]{1})));
        verify(uploader).upload(any(), anyMap());
        verifyPrivateSessionContainsNoUploadDirectories();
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

    @Test void smallVideoUsesRegularCloudinaryUpload() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(local.storeVideoForCloudinary(any(), any())).thenAnswer(call -> stageGenerated(call.getArgument(1), "local-key.mp4", 1));
        AtomicReference<File> uploadedFile = new AtomicReference<>();
        when(uploader.upload(any(File.class), anyMap())).thenAnswer(call -> {
            uploadedFile.set(captureCreatedFile(call.getArgument(0)));
            return Map.of("secure_url", "https://res.cloudinary.com/demo/video/upload/x.mp4",
                    "public_id", "khalil-portfolio/projects/videos/project-uuid", "resource_type", "video", "format", "mp4");
        });

        StoredProjectMedia result = storage.storeVideo(new MockMultipartFile("file", "small.mp4", "video/mp4", new byte[]{1}));

        assertEquals("video", result.resourceType());
        verify(uploader).upload(any(File.class), anyMap());
        verify(uploader, never()).uploadLarge(any(File.class), anyMap());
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

    @Test void rejectsGroupWritableStagingParentWithoutStickyBit() {
        var permissions = EnumSet.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE,
                PosixFilePermission.OWNER_EXECUTE, PosixFilePermission.GROUP_WRITE);
        assertThrows(IOException.class,
                () -> CloudinaryProjectMediaStorageService.verifyParentPermissions(permissions, false));
    }

    @Test void rejectsOtherWritableStagingParentEvenWhenGroupIsNotWritable() {
        var permissions = EnumSet.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE,
                PosixFilePermission.OWNER_EXECUTE, PosixFilePermission.OTHERS_WRITE);
        assertThrows(IOException.class,
                () -> CloudinaryProjectMediaStorageService.verifyParentPermissions(permissions, false));
    }

    @Test void permitsWritableSharedStagingParentOnlyWhenStickyBitIsPresent() throws Exception {
        var permissions = EnumSet.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE,
                PosixFilePermission.OWNER_EXECUTE, PosixFilePermission.OTHERS_WRITE);
        assertDoesNotThrow(() -> CloudinaryProjectMediaStorageService.verifyParentPermissions(permissions, true));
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

    @Test void startupKeepsSessionForLiveProcessAndIgnoresMalformedEntries() throws Exception {
        Path root = tempDirectory.resolve("live-process-staging");
        Files.createDirectory(root);
        Path active = Files.createDirectory(root.resolve("project-cloudinary-instance-" + ProcessHandle.current().pid() + "-active"));
        Path malformed = Files.createDirectory(root.resolve("project-cloudinary-instance-not-a-pid"));
        Path notDirectory = Files.createFile(root.resolve("project-cloudinary-instance-file"));
        Path symlinkTarget = Files.createDirectory(tempDirectory.resolve("instance-target"));
        Path symlink = Files.createSymbolicLink(root.resolve("project-cloudinary-instance-link"), symlinkTarget);

        CloudinaryProjectMediaStorageService restarted =
                new CloudinaryProjectMediaStorageService(cloudinary, properties, local, root);
        try {
            assertTrue(Files.isDirectory(active));
            assertTrue(Files.isDirectory(malformed));
            assertTrue(Files.isRegularFile(notDirectory));
            assertTrue(Files.isSymbolicLink(symlink));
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

    @Test void localMediaKeysContinueToUseLocalDeletion() {
        storage.deleteImage("00000000-0000-0000-0000-000000000000.jpg");
        storage.deleteVideo("00000000-0000-0000-0000-000000000000.mp4");
        verify(local).deleteImage("00000000-0000-0000-0000-000000000000.jpg");
        verify(local).deleteVideo("00000000-0000-0000-0000-000000000000.mp4");
        verifyNoInteractions(cloudinary);
    }

    @Test void cloudinaryDeletionFailureIsMappedAndNeverCallsRealNetwork() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.destroy(eq("khalil-portfolio/projects/videos/project-uuid"), anyMap()))
                .thenThrow(new java.io.IOException("network failure"));
        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.deleteVideo("khalil-portfolio/projects/videos/project-uuid"));
    }

    @Test void cloudinaryDeletionAcceptsAnAlreadyMissingAsset() throws Exception {
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.destroy(eq("project-id"), anyMap())).thenReturn(Map.of("result", "not found"));
        assertDoesNotThrow(() -> storage.deleteImage("project-id"));
    }

    @Test void cloudinaryDeletionRequiresCredentialsAndConfirmedProviderResult() throws Exception {
        properties.setApiSecret("");
        assertThrows(CloudinaryProjectMediaNotConfiguredException.class,
                () -> storage.deleteImage("project-id"));
        verifyNoInteractions(cloudinary);

        properties.setApiSecret("secret");
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.destroy(eq("project-id"), anyMap())).thenReturn(Map.of("result", "pending"));
        assertThrows(CloudinaryProjectMediaStorageException.class,
                () -> storage.deleteImage("project-id"));
    }

    @Test void cloudinaryDeletionIgnoresNullOrBlankIds() {
        storage.deleteImage(null);
        storage.deleteVideo("  ");
        verifyNoInteractions(cloudinary);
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

    private static Map<String, String> validImageResponse() {
        return Map.of("secure_url", "https://res.cloudinary.com/demo/image/upload/x.jpg",
                "public_id", "khalil-portfolio/projects/images/project-uuid", "resource_type", "image", "format", "jpg");
    }

    private void verifyPrivateSessionContainsNoUploadDirectories() throws IOException {
        try (var children = Files.newDirectoryStream(tempDirectory.resolve("staging"))) {
            Path session = children.iterator().next();
            try (var uploads = Files.newDirectoryStream(session)) {
                assertFalse(uploads.iterator().hasNext(), "The per-upload staging directory must be removed");
            }
        }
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
