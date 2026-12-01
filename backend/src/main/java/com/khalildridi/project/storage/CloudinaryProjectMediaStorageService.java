package com.khalildridi.project.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.project.exception.CloudinaryProjectMediaNotConfiguredException;
import com.khalildridi.project.exception.CloudinaryProjectMediaStorageException;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFileAttributeView;
import java.nio.file.attribute.FileAttribute;
import java.nio.file.attribute.PosixFilePermission;
import java.nio.file.attribute.PosixFilePermissions;
import java.nio.file.attribute.UserPrincipal;
import java.util.Comparator;
import java.util.Map;
import java.util.Set;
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
    private static final String INSTANCE_PREFIX = "project-cloudinary-instance-";
    private static final Set<PosixFilePermission> PRIVATE_DIRECTORY_PERMISSIONS = PosixFilePermissions.fromString("rwx------");
    private static final Set<PosixFilePermission> PRIVATE_FILE_PERMISSIONS = PosixFilePermissions.fromString("rw-------");
    private final Cloudinary cloudinary;
    private final CloudinaryProperties properties;
    private final LocalProjectMediaStorageService legacy;
    private final Path stagingRoot;
    private final Path instanceDirectory;

    @Autowired
    public CloudinaryProjectMediaStorageService(Cloudinary cloudinary, CloudinaryProperties properties,
            LocalProjectMediaStorageService legacy,
            @Value("${app.project.storage.staging-dir:${user.home}/.khalil-portfolio/project-media-staging}") String stagingDirectory) {
        this(cloudinary, properties, legacy, Path.of(stagingDirectory));
    }

    CloudinaryProjectMediaStorageService(Cloudinary cloudinary, CloudinaryProperties properties,
            LocalProjectMediaStorageService legacy, Path stagingDirectory) {
        this.cloudinary = cloudinary;
        this.properties = properties;
        this.legacy = legacy;
        this.stagingRoot = initializePrivateDirectory(stagingDirectory);
        cleanupAbandonedInstances(this.stagingRoot);
        this.instanceDirectory = createPrivateChild(this.stagingRoot, INSTANCE_PREFIX
                + ProcessHandle.current().pid() + "-" + UUID.randomUUID());
    }

    @Override public StoredProjectMedia storeImage(MultipartFile file) { return store(file, true); }
    @Override public StoredProjectMedia storeVideo(MultipartFile file) { return store(file, false); }

    private StoredProjectMedia store(MultipartFile file, boolean image) {
        try { properties.requireConfigured(); }
        catch (IllegalStateException e) { throw new CloudinaryProjectMediaNotConfiguredException(); }
        Path directory = null;
        try {
            directory = createPrivateTempDirectory();
            StoredProjectMedia staged = image
                    ? legacy.storeImageForCloudinary(file, directory)
                    : legacy.storeVideoForCloudinary(file, directory);
            Path temp = directory.resolve(staged.key()).normalize();
            if (!temp.getParent().equals(directory) || Files.isSymbolicLink(temp)
                    || !Files.isRegularFile(temp, LinkOption.NOFOLLOW_LINKS)) {
                throw new IOException("Validated media was not staged as a private regular file");
            }
            verifyPrivateFile(temp);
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
        } catch (com.khalildridi.project.exception.InvalidProjectMediaException
                 | com.khalildridi.project.exception.ProjectMediaTooLargeException
                 | com.khalildridi.project.exception.UnsupportedProjectMediaFormatException e) {
            throw e;
        } catch (Exception e) {
            LOG.error("Project media Cloudinary upload failed: providerError={}", safeDiagnostics(e));
            throw new CloudinaryProjectMediaStorageException("Cloudinary project media upload failed", e);
        } finally {
            if (directory != null) cleanupTemporaryUpload(directory);
        }
    }

    /** Creates a per-upload directory below the app-owned private staging root. */
    Path createPrivateTempDirectory() throws IOException {
        Path directory = Files.createTempDirectory(instanceDirectory, "project-cloudinary-", directoryAttribute());
        verifyPrivateDirectory(directory);
        return directory;
    }

    private static Path initializePrivateDirectory(Path configuredDirectory) {
        Path absolute = configuredDirectory.toAbsolutePath().normalize();
        try {
            Path current = absolute.getRoot();
            for (Path part : absolute) {
                current = current.resolve(part);
                if (Files.isSymbolicLink(current)) throw new IOException("Staging path must not contain symbolic links");
                if (!Files.exists(current, LinkOption.NOFOLLOW_LINKS)) {
                    try { Files.createDirectory(current, directoryAttribute()); }
                    catch (FileAlreadyExistsException ignored) { }
                }
                if (!Files.isDirectory(current, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Staging path component is not a directory");
                requirePosixDirectory(current);
                if (!current.equals(absolute)) verifyParentIsNotPubliclyWritable(current);
            }

            UserPrincipal expectedOwner = Files.getOwner(Path.of(System.getProperty("user.home")), LinkOption.NOFOLLOW_LINKS);
            UserPrincipal actualOwner = Files.getOwner(absolute, LinkOption.NOFOLLOW_LINKS);
            if (!expectedOwner.equals(actualOwner)) throw new IOException("Staging directory is not owned by the application user");
            Files.setPosixFilePermissions(absolute, PRIVATE_DIRECTORY_PERMISSIONS);
            if (!Files.getPosixFilePermissions(absolute, LinkOption.NOFOLLOW_LINKS).equals(PRIVATE_DIRECTORY_PERMISSIONS)) {
                throw new IOException("Staging directory permissions are not private");
            }
            return absolute;
        } catch (IOException | UnsupportedOperationException e) {
            throw new IllegalStateException("Unable to initialize a private project media staging directory", e);
        }
    }

    private static void requirePosixDirectory(Path directory) throws IOException {
        PosixFileAttributeView view = Files.getFileAttributeView(directory, PosixFileAttributeView.class, LinkOption.NOFOLLOW_LINKS);
        if (view == null) throw new IOException("Secure POSIX permissions are unavailable for media staging");
    }

    private static void verifyParentIsNotPubliclyWritable(Path directory) throws IOException {
        Set<PosixFilePermission> permissions = Files.getPosixFilePermissions(directory, LinkOption.NOFOLLOW_LINKS);
        int mode = (Integer) Files.getAttribute(directory, "unix:mode", LinkOption.NOFOLLOW_LINKS);
        verifyParentPermissions(permissions, (mode & 0_1000) != 0);
    }

    static void verifyParentPermissions(Set<PosixFilePermission> permissions, boolean stickyBit) throws IOException {
        if ((permissions.contains(PosixFilePermission.GROUP_WRITE) || permissions.contains(PosixFilePermission.OTHERS_WRITE))
                && !stickyBit) {
            throw new IOException("Staging parent directory is publicly writable");
        }
    }

    private static FileAttribute<Set<PosixFilePermission>> directoryAttribute() {
        return PosixFilePermissions.asFileAttribute(PRIVATE_DIRECTORY_PERMISSIONS);
    }

    private static Path createPrivateChild(Path parent, String name) {
        Path child = parent.resolve(name);
        try {
            Files.createDirectory(child, directoryAttribute());
            verifyPrivateDirectory(child);
            return child;
        } catch (IOException | UnsupportedOperationException e) {
            throw new IllegalStateException("Unable to create private project media staging session", e);
        }
    }

    private static void verifyPrivateDirectory(Path directory) throws IOException {
        if (Files.isSymbolicLink(directory) || !Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)
                || !Files.getPosixFilePermissions(directory, LinkOption.NOFOLLOW_LINKS).equals(PRIVATE_DIRECTORY_PERMISSIONS)) {
            throw new IOException("Temporary media directory permissions are not private");
        }
    }

    private static void verifyPrivateFile(Path file) throws IOException {
        if (Files.isSymbolicLink(file) || !Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)
                || !Files.getPosixFilePermissions(file, LinkOption.NOFOLLOW_LINKS).equals(PRIVATE_FILE_PERMISSIONS)) {
            throw new IOException("Temporary media file permissions are not private");
        }
    }

    private static void cleanupAbandonedInstances(Path root) {
        try (var children = Files.newDirectoryStream(root, INSTANCE_PREFIX + "*")) {
            for (Path child : children) {
                if (Files.isSymbolicLink(child) || !Files.isDirectory(child, LinkOption.NOFOLLOW_LINKS)) continue;
                String name = child.getFileName().toString().substring(INSTANCE_PREFIX.length());
                int separator = name.indexOf('-');
                if (separator < 1) continue;
                try {
                    long pid = Long.parseLong(name.substring(0, separator));
                    if (ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false)) continue;
                    deleteTree(child);
                } catch (NumberFormatException e) {
                    LOG.warn("Ignoring unrecognized media staging directory name");
                }
            }
        } catch (IOException e) {
            throw new IllegalStateException("Unable to inspect private project media staging directory", e);
        }
    }

    private static void deleteTree(Path directory) throws IOException {
        try (var paths = Files.walk(directory)) {
            for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
        }
    }

    private void cleanupTemporaryUpload(Path directory) {
        if (directory == null || !directory.startsWith(instanceDirectory) || directory.equals(instanceDirectory)) {
            LOG.error("Refusing to clean a temporary media path outside the private staging session");
            return;
        }
        try { deleteTree(directory); }
        catch (IOException e) { LOG.warn("Unable to remove temporary project media directory"); }
    }

    @PreDestroy
    void cleanupInstanceDirectory() {
        try { deleteTree(instanceDirectory); }
        catch (IOException e) { LOG.warn("Unable to remove project media staging session directory"); }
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
