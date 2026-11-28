package com.khalildridi.profile.storage;

public interface ResumeStorageService {
    StoredResume store(byte[] pdf);
    void delete(String publicId, String resourceType);
}
