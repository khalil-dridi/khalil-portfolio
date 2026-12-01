package com.khalildridi.project.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.project.exception.CloudinaryProjectMediaNotConfiguredException;
import com.khalildridi.project.exception.CloudinaryProjectMediaStorageException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.Set;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
@Primary
public class CloudinaryProjectMediaStorageService implements ProjectMediaStorageService {
    private static final Pattern AUTH_VALUE = Pattern.compile("(?i)(api[_ -]?(?:key|secret)|authorization)\\s*[:=]\\s*[^\\s,;]+");
    private static final Pattern CLOUDINARY_URL = Pattern.compile("(?i)cloudinary://[^\\s\\\"']+");
    private static final Pattern BEARER = Pattern.compile("(?i)\\bBearer\\s+[A-Za-z0-9._~+/-]+=*");
    private static final Logger LOG = LoggerFactory.getLogger(CloudinaryProjectMediaStorageService.class);
    private static final String IMAGE_FOLDER = "khalil-portfolio/projects/images";
    private static final String VIDEO_FOLDER = "khalil-portfolio/projects/videos";
    private final Cloudinary cloudinary;
    private final CloudinaryProperties properties;
    private final LocalProjectMediaStorageService legacy;

    public CloudinaryProjectMediaStorageService(Cloudinary cloudinary, CloudinaryProperties properties,
                                                LocalProjectMediaStorageService legacy) {
        this.cloudinary = cloudinary;
        this.properties = properties;
        this.legacy = legacy;
    }

    @Override public StoredProjectMedia storeImage(MultipartFile file) { return store(file, true); }
    @Override public StoredProjectMedia storeVideo(MultipartFile file) { return store(file, false); }

    private StoredProjectMedia store(MultipartFile file, boolean image) {
        try { properties.requireConfigured(); }
        catch (IllegalStateException e) { throw new CloudinaryProjectMediaNotConfiguredException(); }
        StoredProjectMedia staged = image ? legacy.storeImage(file) : legacy.storeVideo(file);
        Path temp = null;
        try {
            Resource resource = image ? legacy.readImage(staged.key()) : legacy.readVideo(staged.key());
            temp = createPrivateTempFile(image ? ".image" : ".video");
            try (var input = resource.getInputStream()) { Files.copy(input, temp, java.nio.file.StandardCopyOption.REPLACE_EXISTING); }
            String resourceType = image ? "image" : "video";
            String publicId = "project-" + UUID.randomUUID();
            Map options = ObjectUtils.asMap("resource_type", resourceType, "folder", image ? IMAGE_FOLDER : VIDEO_FOLDER,
                    "public_id", publicId, "use_filename", false, "unique_filename", false, "overwrite", false);
            Map result = !image && Files.size(temp) > 20L * 1024 * 1024
                    ? cloudinary.uploader().uploadLarge(temp.toFile(), options)
                    : cloudinary.uploader().upload(temp.toFile(), options);
            String url = required(result, "secure_url");
            String id = required(result, "public_id");
            String type = required(result, "resource_type");
            String format = required(result, "format");
            if (!resourceType.equals(type)) throw new IOException("Unexpected Cloudinary resource type");
            return new StoredProjectMedia(null, image ? "image/" + format : "video/" + format,
                    url, id, type, format, "CLOUDINARY");
        } catch (Exception e) {
            LOG.error("Project media Cloudinary upload failed: providerError={}", safeDiagnostics(e));
            throw new CloudinaryProjectMediaStorageException("Cloudinary project media upload failed", e);
        } finally {
            try {
                if (image) legacy.deleteImage(staged.key()); else legacy.deleteVideo(staged.key());
            } catch (RuntimeException e) {
                LOG.warn("Unable to remove validated staging media: exceptionType={}", e.getClass().getName());
            }
            if (temp != null) {
                try {
                    Path privateDirectory = temp.getParent();
                    Files.deleteIfExists(temp);
                    Files.deleteIfExists(privateDirectory);
                } catch (IOException e) {
                    LOG.warn("Unable to remove temporary project media file");
                }
            }
        }
    }

    /** Creates an upload copy inside a private directory so other local users cannot read or replace it. */
    Path createPrivateTempFile(String suffix) throws IOException {
        Path directory = Files.createTempDirectory("project-cloudinary-");
        try {
            try {
                Files.setPosixFilePermissions(directory, PosixFilePermissions.fromString("rwx------"));
            } catch (UnsupportedOperationException ignored) {
                // The platform's secure temporary-directory ACL protects the directory on non-POSIX systems.
            }
            Path file;
            try {
                file = Files.createTempFile(directory, "upload-", suffix,
                        PosixFilePermissions.asFileAttribute(Set.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE)));
            } catch (UnsupportedOperationException ignored) {
                file = Files.createTempFile(directory, "upload-", suffix);
            }
            return file;
        } catch (IOException | RuntimeException e) {
            Files.deleteIfExists(directory);
            throw e;
        }
    }

    private String required(Map result, String key) throws IOException {
        Object value = result.get(key);
        if (!(value instanceof String text) || text.isBlank()) throw new IOException("Cloudinary returned incomplete metadata");
        return text;
    }

    @Override public Resource readImage(String key) throws IOException { return legacy.readImage(key); }
    @Override public Resource readVideo(String key) throws IOException { return legacy.readVideo(key); }
    @Override public void deleteImage(String idOrKey) { if (isLocalKey(idOrKey, true)) legacy.deleteImage(idOrKey); else delete(idOrKey, "image"); }
    @Override public void deleteVideo(String idOrKey) { if (isLocalKey(idOrKey, false)) legacy.deleteVideo(idOrKey); else delete(idOrKey, "video"); }
    private boolean isLocalKey(String value, boolean image) {
        return value != null && value.matches(image ? "[a-f0-9-]{36}\\.(jpg|png|webp)" : "[a-f0-9-]{36}\\.(mp4|webm)");
    }
    private void delete(String publicId, String resourceType) {
        if (publicId == null || publicId.isBlank()) return;
        try { properties.requireConfigured(); }
        catch (IllegalStateException e) { throw new CloudinaryProjectMediaNotConfiguredException(); }
        try {
            Map result = cloudinary.uploader().destroy(publicId, ObjectUtils.asMap("resource_type", resourceType, "type", "upload"));
            Object status = result.get("result");
            if (!"ok".equals(status) && !"not found".equals(status)) throw new IOException("Cloudinary deletion not confirmed");
        } catch (Exception e) {
            LOG.error("Project media Cloudinary deletion failed: type={}, providerError={}", resourceType, safeDiagnostics(e));
            throw new CloudinaryProjectMediaStorageException("Cloudinary project media deletion failed", e);
        }
    }

    private String safeDiagnostics(Throwable failure) {
        StringBuilder details = new StringBuilder();
        for (Throwable current = failure; current != null; current = current.getCause()) {
            if (details.length() > 0) details.append(" | ");
            details.append(current.getClass().getSimpleName()).append(": ");
            String message = current.getMessage() == null ? "No provider message" : current.getMessage();
            if (properties.getApiSecret() != null && !properties.getApiSecret().isBlank()) message = message.replace(properties.getApiSecret(), "[REDACTED]");
            if (properties.getApiKey() != null && !properties.getApiKey().isBlank()) message = message.replace(properties.getApiKey(), "[REDACTED]");
            message = CLOUDINARY_URL.matcher(message).replaceAll("cloudinary://[REDACTED]");
            message = BEARER.matcher(message).replaceAll("Bearer [REDACTED]");
            message = AUTH_VALUE.matcher(message).replaceAll("$1=[REDACTED]");
            details.append(message.replaceAll("[\\p{Cntrl}&&[^\\t]]", " "));
        }
        return details.length() > 600 ? details.substring(0, 600) + "…" : details.toString();
    }
}
