package com.khalildridi.profile.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.profile.exception.CloudinaryNotConfiguredException;
import com.khalildridi.profile.exception.ImageStorageException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;

@Service
@Primary
public class CloudinaryProfileImageStorageService implements ProfileImageStorageService {

    private static final Logger log =
            LoggerFactory.getLogger(CloudinaryProfileImageStorageService.class);

    private static final String RESOURCE_TYPE = "image";

    private static final String FOLDER =
            "khalil-portfolio/profile/images";

    private final Cloudinary cloudinary;
    private final CloudinaryProperties properties;
    private final LocalProfileImageStorageService legacy;

    public CloudinaryProfileImageStorageService(
            Cloudinary cloudinary,
            CloudinaryProperties properties,
            LocalProfileImageStorageService legacy
    ) {
        this.cloudinary = cloudinary;
        this.properties = properties;
        this.legacy = legacy;
    }

    @Override
    public StoredImage store(MultipartFile file) {

        requireConfigured();

        // Validate the image using the existing local storage implementation.
        StoredImage staged = legacy.store(file);

        try {
            byte[] data = legacy.read(staged.key());

            Map result = cloudinary.uploader().upload(
                    data,
                    ObjectUtils.asMap(
                            "resource_type", RESOURCE_TYPE,
                            "folder", FOLDER,
                            "public_id", "profile-" + UUID.randomUUID(),
                            "use_filename", false,
                            "unique_filename", false,
                            "overwrite", false
                    )
            );

            String secureUrl = required(result, "secure_url");
            String publicId = required(result, "public_id");
            String resourceType = required(result, "resource_type");

            if (!RESOURCE_TYPE.equals(resourceType)) {
                throw new IOException("Unexpected Cloudinary resource type");
            }

            return new StoredImage(
                    null,
                    staged.contentType(),
                    secureUrl,
                    publicId,
                    resourceType
            );

        } catch (Exception e) {
            log.error(
                    "Cloudinary profile image upload failed: exceptionType={}, httpStatus={}, providerMessage={}",
                    e.getClass().getName(),
                    CloudinaryFailureDiagnostics.httpStatus(e),
                    CloudinaryFailureDiagnostics.describe(e, properties)
            );

            throw new ImageStorageException(
                    "Cloudinary profile image upload failed", e
            );

        } finally {
            // Remove the temporary local copy.
            try {
                legacy.delete(staged.key());
            } catch (RuntimeException e) {
                log.warn("Unable to clean temporary profile image");
            }
        }
    }

    @Override
    public byte[] read(String key) throws IOException {

        // Compatibility with images stored locally before migration.
        return legacy.read(key);
    }

    @Override
    public void delete(String reference) {

        if (reference == null || reference.isBlank()) {
            return;
        }

        // Delete legacy local images.
        if (reference.matches("[a-f0-9-]{36}\\.(jpg|png|webp)")) {
            legacy.delete(reference);
            return;
        }

        requireConfigured();

        try {
            Map result = cloudinary.uploader().destroy(
                    reference,
                    ObjectUtils.asMap(
                            "resource_type", RESOURCE_TYPE,
                            "type", "upload"
                    )
            );

            Object status = result.get("result");

            if (!"ok".equals(status) && !"not found".equals(status)) {
                throw new IOException("Cloudinary deletion was not confirmed");
            }

        } catch (Exception e) {
            log.error(
                    "Cloudinary profile image deletion failed: exceptionType={}, providerMessage={}",
                    e.getClass().getName(),
                    CloudinaryFailureDiagnostics.describe(e, properties)
            );

            throw new ImageStorageException(
                    "Cloudinary profile image deletion failed", e
            );
        }
    }

    private void requireConfigured() {
        try {
            properties.requireConfigured();
        } catch (IllegalStateException e) {
            throw new CloudinaryNotConfiguredException();
        }
    }

    private String required(Map result, String key) throws IOException {

        Object value = result.get(key);

        if (!(value instanceof String text) || text.isBlank()) {
            throw new IOException("Cloudinary returned incomplete metadata");
        }

        return text;
    }
}