package com.khalildridi.profile.exception;

public class ResumeTooLargeException extends ResumeValidationException {
    public ResumeTooLargeException() { super("Resume exceeds the configured size limit"); }
}
