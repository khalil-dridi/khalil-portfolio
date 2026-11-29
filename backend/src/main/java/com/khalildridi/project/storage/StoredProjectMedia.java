package com.khalildridi.project.storage;

public record StoredProjectMedia(String key, String contentType, String secureUrl, String publicId,
                                 String resourceType, String format, String provider) {
    public StoredProjectMedia(String key, String contentType) {
        this(key, contentType, null, null, null, null, "LOCAL");
    }
}
