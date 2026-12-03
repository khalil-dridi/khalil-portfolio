package com.khalildridi.profile.storage;

public record StoredImage(
        String key,
        String contentType,
        String secureUrl,
        String publicId,
        String resourceType
) {
    public StoredImage(String key, String contentType) {
        this(key, contentType, null, null, null);
    }
}