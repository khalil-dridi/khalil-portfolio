package com.khalildridi.profile.storage;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.khalildridi.config.CloudinaryProperties;
import com.khalildridi.profile.exception.CloudinaryNotConfiguredException;
import com.khalildridi.profile.exception.ResumeStorageException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;

@Service
public class CloudinaryResumeStorageService implements ResumeStorageService {
    private static final Logger log = LoggerFactory.getLogger(CloudinaryResumeStorageService.class);
    private static final String RESOURCE_TYPE = "raw";
    private static final String FOLDER = "khalil-portfolio/profile/cv";
    private final Cloudinary cloudinary;
    private final CloudinaryProperties properties;

    public CloudinaryResumeStorageService(Cloudinary cloudinary, CloudinaryProperties properties) {
        this.cloudinary = cloudinary;
        this.properties = properties;
    }

    @Override
    public StoredResume store(byte[] pdf) {
        requireConfigured();
        String publicId = "cv-" + UUID.randomUUID() + ".pdf";
        try {
            Map result = cloudinary.uploader().upload(pdf, ObjectUtils.asMap(
                    "resource_type", RESOURCE_TYPE,
                    "public_id", publicId,
                    "folder", FOLDER,
                    "use_filename", false,
                    "unique_filename", false,
                    "overwrite", false
            ));
            Object secureUrl = result.get("secure_url");
            Object returnedPublicId = result.get("public_id");
            Object returnedResourceType = result.get("resource_type");
            if (!(secureUrl instanceof String url) || url.isBlank()
                    || !(returnedPublicId instanceof String id) || id.isBlank()
                    || !(returnedResourceType instanceof String type) || !RESOURCE_TYPE.equals(type)) {
                throw new IOException("Cloudinary returned incomplete resume metadata");
            }
            return new StoredResume(url, id, type);
        } catch (Exception e) {
            log.error("Cloudinary resume upload failed: exceptionType={}, httpStatus={}, providerMessage={}",
                    e.getClass().getName(), CloudinaryFailureDiagnostics.httpStatus(e),
                    CloudinaryFailureDiagnostics.describe(e, properties));
            throw new ResumeStorageException("Cloudinary resume upload failed", e);
        }
    }

    @Override
    public void delete(String publicId, String resourceType) {
        requireConfigured();
        if (publicId == null || publicId.isBlank() || !RESOURCE_TYPE.equals(resourceType)) {
            throw new ResumeStorageException("Stored resume metadata is invalid", new IllegalArgumentException("Invalid Cloudinary asset reference"));
        }
        try {
            Map result = cloudinary.uploader().destroy(publicId, ObjectUtils.asMap("resource_type", RESOURCE_TYPE, "type", "upload"));
            Object status = result.get("result");
            if (!("ok".equals(status) || "not found".equals(status))) {
                throw new IOException("Cloudinary did not confirm resume deletion");
            }
        } catch (Exception e) {
            log.error("Cloudinary resume deletion failed: exceptionType={}, httpStatus={}, providerMessage={}",
                    e.getClass().getName(), CloudinaryFailureDiagnostics.httpStatus(e),
                    CloudinaryFailureDiagnostics.describe(e, properties));
            throw new ResumeStorageException("Cloudinary resume deletion failed", e);
        }
    }

    private void requireConfigured() {
        try { properties.requireConfigured(); }
        catch (IllegalStateException e) { throw new CloudinaryNotConfiguredException(); }
    }
}
