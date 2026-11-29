package com.khalildridi.project.exception;

public class CloudinaryProjectMediaNotConfiguredException extends RuntimeException {
    public CloudinaryProjectMediaNotConfiguredException() { super("Cloudinary is not configured"); }
}
