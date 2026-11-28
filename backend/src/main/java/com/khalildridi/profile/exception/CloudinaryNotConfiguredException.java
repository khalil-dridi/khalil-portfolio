package com.khalildridi.profile.exception;

public class CloudinaryNotConfiguredException extends RuntimeException {
    public CloudinaryNotConfiguredException() { super("Cloudinary storage is not configured"); }
}
